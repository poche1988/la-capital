using LaCapital.Domain.Players;

namespace LaCapital.UnitTests;

public class PlayerTests
{
    private static readonly DateTimeOffset Now = new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Create_grants_starting_resources()
    {
        var player = Player.Create("  Rosarino ", Now);

        Assert.Equal("Rosarino", player.DisplayName);
        Assert.Equal(1, player.Level);
        Assert.Equal(100, player.PaintDeciliters);
        Assert.Equal(1_000, player.Currency);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("abcdefghijklmnopqrstuvwxyz")]
    public void Create_rejects_invalid_names(string name) =>
        Assert.Throws<ArgumentException>(() => Player.Create(name, Now));
}
