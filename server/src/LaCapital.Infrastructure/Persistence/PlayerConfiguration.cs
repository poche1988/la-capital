using LaCapital.Domain.Players;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace LaCapital.Infrastructure.Persistence;

internal sealed class PlayerConfiguration : IEntityTypeConfiguration<Player>
{
    public void Configure(EntityTypeBuilder<Player> builder)
    {
        builder.ToTable("players");
        builder.HasKey(p => p.Id);
        builder.Property(p => p.DisplayName).HasMaxLength(Player.MaxDisplayNameLength).IsRequired();
        builder.HasIndex(p => p.DisplayName).IsUnique();
    }
}
