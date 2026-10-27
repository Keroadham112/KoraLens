using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace FootballAnalyzer.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddTeamNames : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Team0Name",
                table: "Matches",
                type: "TEXT",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Team1Name",
                table: "Matches",
                type: "TEXT",
                maxLength: 100,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Team0Name",
                table: "Matches");

            migrationBuilder.DropColumn(
                name: "Team1Name",
                table: "Matches");
        }
    }
}
