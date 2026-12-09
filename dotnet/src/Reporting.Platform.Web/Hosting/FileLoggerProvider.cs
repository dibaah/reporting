using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;

namespace Reporting.Platform.Web.Hosting;

/// <summary>
/// A small append-only file log for the Windows service, where the console output goes
/// nowhere. One file per day, two weeks kept, one line per entry, so an operator can read
/// it with Notepad and support it over the phone. Not a replacement for the Event Log:
/// exceptions still reach it through the console sink while running interactively.
/// </summary>
public sealed class FileLoggerProvider : ILoggerProvider
{
    private readonly string _folder;
    private readonly int _keepDays;
    private readonly LogLevel _minimum;
    private readonly ConcurrentDictionary<string, FileLogger> _loggers = new(StringComparer.Ordinal);
    private readonly Lock _gate = new();
    private DateOnly _currentDay;
    private string _currentPath = "";

    public FileLoggerProvider(string folder, LogLevel minimum = LogLevel.Information, int keepDays = 14)
    {
        _folder = folder;
        _minimum = minimum;
        _keepDays = keepDays;
        Directory.CreateDirectory(_folder);
        DeleteOldFiles();
    }

    public ILogger CreateLogger(string categoryName) =>
        _loggers.GetOrAdd(categoryName, name => new FileLogger(this, name));

    public void Dispose() => _loggers.Clear();

    internal bool IsEnabled(LogLevel level) => level != LogLevel.None && level >= _minimum;

    internal void Write(LogLevel level, string category, string message, Exception? exception)
    {
        var now = DateTimeOffset.Now;
        var line = $"{now:yyyy-MM-dd HH:mm:ss.fff} {Level(level),-5} {category} — {message}";
        if (exception is not null)
        {
            line += Environment.NewLine + exception;
        }

        lock (_gate)
        {
            try
            {
                Roll(now);
                File.AppendAllText(_currentPath, line + Environment.NewLine);
            }
            catch (IOException)
            {
                // A full disk must not take the dashboard down; the next entry tries again.
            }
            catch (UnauthorizedAccessException)
            {
            }
        }
    }

    private void Roll(DateTimeOffset now)
    {
        var day = DateOnly.FromDateTime(now.DateTime);
        if (day == _currentDay && _currentPath.Length > 0)
        {
            return;
        }

        _currentDay = day;
        _currentPath = Path.Combine(_folder, $"host-{day:yyyyMMdd}.log");
        DeleteOldFiles();
    }

    private void DeleteOldFiles()
    {
        try
        {
            var cutoff = DateTime.Now.Date.AddDays(-_keepDays);
            foreach (var file in Directory.EnumerateFiles(_folder, "host-*.log"))
            {
                if (File.GetLastWriteTime(file) < cutoff)
                {
                    File.Delete(file);
                }
            }
        }
        catch (IOException)
        {
        }
    }

    private static string Level(LogLevel level) => level switch
    {
        LogLevel.Trace => "TRACE",
        LogLevel.Debug => "DEBUG",
        LogLevel.Information => "INFO",
        LogLevel.Warning => "WARN",
        LogLevel.Error => "ERROR",
        LogLevel.Critical => "CRIT",
        _ => "INFO",
    };

    private sealed class FileLogger(FileLoggerProvider provider, string category) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => provider.IsEnabled(logLevel);

        public void Log<TState>(
            LogLevel logLevel, EventId eventId, TState state, Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            if (!IsEnabled(logLevel))
            {
                return;
            }

            provider.Write(logLevel, category, formatter(state, exception), exception);
        }
    }
}
