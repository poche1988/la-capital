using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LaCapital.Infrastructure.Persistence.Migrations;

/// <inheritdoc />
public partial class _20261223005051_InitialCreate : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "players",
            columns: table => new
            {
                Id = table.Column<Guid>(type: "uuid", nullable: false),
                DisplayName = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                Level = table.Column<int>(type: "integer", nullable: false),
                Experience = table.Column<long>(type: "bigint", nullable: false),
                PaintDeciliters = table.Column<int>(type: "integer", nullable: false),
                Currency = table.Column<long>(type: "bigint", nullable: false),
                CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_players", x => x.Id);
            });

        migrationBuilder.CreateIndex(
            name: "IX_players_DisplayName",
            table: "players",
            column: "DisplayName",
            unique: true);
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(
            name: "players");
    }
}
