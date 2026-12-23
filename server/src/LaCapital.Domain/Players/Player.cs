namespace LaCapital.Domain.Players;

/// <summary>A player's persistent account-level state. Starting resources come from the game design spec.</summary>
public sealed class Player
{
    public const int StartingPaintDeciliters = 100; // 10.0 L, stored as integer deciliters
    public const long StartingCurrency = 1_000;
    public const int MaxDisplayNameLength = 24;

    private Player() { DisplayName = string.Empty; }

    public Guid Id { get; private set; }
    public string DisplayName { get; private set; }
    public int Level { get; private set; }
    public long Experience { get; private set; }
    public int PaintDeciliters { get; private set; }
    public long Currency { get; private set; }
    public DateTimeOffset CreatedAt { get; private set; }

    public static Player Create(string displayName, DateTimeOffset now)
    {
        var name = displayName?.Trim() ?? string.Empty;
        if (name.Length is 0 or > MaxDisplayNameLength)
        {
            throw new ArgumentException(
                $"Display name must be 1-{MaxDisplayNameLength} characters.", nameof(displayName));
        }

        return new Player
        {
            Id = Guid.NewGuid(),
            DisplayName = name,
            Level = 1,
            Experience = 0,
            PaintDeciliters = StartingPaintDeciliters,
            Currency = StartingCurrency,
            CreatedAt = now,
        };
    }
}
