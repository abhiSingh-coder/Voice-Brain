using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace VoiceBrain.Api.Migrations
{
    /// <inheritdoc />
    public partial class PendingEditProposal : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "HasProposal",
                table: "PendingEdits",
                type: "bit",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ProposedDueAt",
                table: "PendingEdits",
                type: "datetimeoffset",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProposedTitle",
                table: "PendingEdits",
                type: "nvarchar(max)",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HasProposal",
                table: "PendingEdits");

            migrationBuilder.DropColumn(
                name: "ProposedDueAt",
                table: "PendingEdits");

            migrationBuilder.DropColumn(
                name: "ProposedTitle",
                table: "PendingEdits");
        }
    }
}
