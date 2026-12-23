# DATABASE

PostgreSQL via EF Core (code-first, migrations in server/src/LaCapital.Infrastructure/Persistence/Migrations). Current tables: players. Money and paint are stored as integers. Economy changes will go through an auditable ledger with atomic updates.

