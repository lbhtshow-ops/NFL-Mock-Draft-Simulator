"""Read-only local PostgreSQL identity and simulator-dataset preflight."""
import json
import os
import sys
import psycopg2
from psycopg2 import sql

REPOSITORY_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if REPOSITORY_ROOT not in sys.path:
    sys.path.insert(0, REPOSITORY_ROOT)
from backend.apps.application_inventory_2027 import runtime_inventory_rows
from backend.apps.runtime_prospect_identity import reconcile_database_population

EXPECTED_TABLE_COLUMNS = {
    "teams": {"id", "name", "qb", "rb", "wr", "te", "ot", "iol", "de", "dt", "lb", "cb", "s", "year"},
    "players": {"id", "name", "position", "college", "rank", "year"},
    "draft_picks": {"id", "pick_number", "round", "year", "current_team_id", "original_team_id"},
    "mock_drafts": {"id", "name", "num_rounds", "year"},
    "mock_draft_picks": {"id", "mock_draft_id", "player_id", "team_id", "draft_pick_id", "original_team_id"},
    "user_controlled_teams": {"id", "mock_draft_id", "team_id"},
}
EXPECTED_TEAMS = {"Cardinals", "49ers", "Seahawks", "Rams", "Falcons", "Saints", "Panthers", "Buccaneers", "Bears", "Lions", "Packers", "Vikings", "Cowboys", "Eagles", "Commanders", "Giants", "Bills", "Dolphins", "Jets", "Patriots", "Colts", "Jaguars", "Texans", "Titans", "Chiefs", "Broncos", "Chargers", "Raiders", "Ravens", "Steelers", "Browns", "Bengals"}
BASELINE_PROSPECT_ROWS = runtime_inventory_rows(include_prepared_expansion=False)
PREPARED_PROSPECT_ROWS = runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=False)
# BETA-13 Gate 5: a database synchronized with the four owner-authorized additions.
GATE5_PROSPECT_ROWS = runtime_inventory_rows(include_prepared_expansion=True, include_gate5_additions=True)
SELECTABLE_PROJECTION_IDENTITY_COUNT = 332

def required(name):
    value = os.environ.get(name)
    if not value:
        raise RuntimeError("Missing required local setting: " + name)
    return value

def scalar(cursor, statement, parameters=()):
    cursor.execute(statement, parameters)
    return cursor.fetchone()[0]

def inspect_database(database, options):
    result = {"database": database, "accessible": False, "errors": []}
    connection = None
    try:
        connection = psycopg2.connect(dbname=database, **options)
        connection.set_session(readonly=True, autocommit=True)
        with connection.cursor() as cursor:
            result["accessible"] = True
            result["searchPath"] = scalar(cursor, "SELECT current_setting('search_path')")
            cursor.execute("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' ORDER BY table_name, ordinal_position")
            columns = {}
            for table, column in cursor.fetchall():
                columns.setdefault(table, []).append(column)
            result["requiredTables"] = {table: {"present": table in columns, "missingColumns": sorted(expected - set(columns.get(table, [])))} for table, expected in EXPECTED_TABLE_COLUMNS.items()}
            result["schemaCompatible"] = all(row["present"] and not row["missingColumns"] for row in result["requiredTables"].values())
            if not result["schemaCompatible"]:
                result["contractComplete"] = False
                return result

            cursor.execute("SELECT id, name FROM public.teams WHERE year=2026 ORDER BY id")
            teams = cursor.fetchall()
            names = [row[1] for row in teams]
            result["teams2026"] = {"rows": len(teams), "uniqueIds": len({row[0] for row in teams}), "uniqueNames": len(set(names)), "identitySetMatch": set(names) == EXPECTED_TEAMS}

            cursor.execute("SELECT id, name, position, college, rank FROM public.players WHERE year=2027")
            players = cursor.fetchall()
            database_rows = [{"id": row[0], "name": row[1], "position": row[2], "college": row[3], "rank": row[4], "year": 2027} for row in players]
            baseline_reconciliation = reconcile_database_population(database_rows, BASELINE_PROSPECT_ROWS)
            prepared_reconciliation = reconcile_database_population(database_rows, PREPARED_PROSPECT_ROWS)
            gate5_reconciliation = reconcile_database_population(database_rows, GATE5_PROSPECT_ROWS)
            gate5_materialized = bool(gate5_reconciliation["integrity_valid"] and gate5_reconciliation["authorized_inventory_fully_present"])
            prepared_materialized = gate5_materialized or bool(prepared_reconciliation["integrity_valid"] and prepared_reconciliation["authorized_inventory_fully_present"])
            if gate5_materialized:
                reconciliation, active_rows = gate5_reconciliation, GATE5_PROSPECT_ROWS
            elif prepared_materialized:
                reconciliation, active_rows = prepared_reconciliation, PREPARED_PROSPECT_ROWS
            else:
                reconciliation, active_rows = baseline_reconciliation, BASELINE_PROSPECT_ROWS
            result["gate5AdditionsMaterialized"] = gate5_materialized
            active_identities = {(row["name"], row["position"], row["college"]) for row in active_rows}
            player_identities = {(row[1], row[2], row[3]) for row in players}
            extra_identities = player_identities - active_identities
            missing_identities = active_identities - player_identities
            result["prospects2027"] = {"rows": len(players), "uniqueIds": len({row[0] for row in players}), "uniqueIdentityTuples": len(player_identities), "uniqueRanks": len({row[4] for row in players}), "identitySetMatch": player_identities == active_identities, "runtimeInventoryFullyPresent": reconciliation["authorized_inventory_fully_present"], "allowedPreservedLegacyDifference": reconciliation["integrity_valid"], "extraIdentities": [list(row) for row in sorted(extra_identities)], "missingIdentities": [list(row) for row in sorted(missing_identities)], "compatibleIdentityMatches": [{key: list(value) if isinstance(value, tuple) else value for key, value in row.items()} for row in reconciliation["compatible_matches"]], "preservedNonDraftableIdentities": [list(row) for row in reconciliation["preserved_non_draftable"]], "unresolvedApplicationIdentities": [list(row) for row in reconciliation["unresolved_application_identities"]], "missingAuthorizedIdentities": [list(row) for row in reconciliation["missing_authorized"]], "unauthorizedExtraIdentities": [list(row) for row in reconciliation["unauthorized_extras"]], "duplicateDatabaseIdentities": [list(row) for row in reconciliation["duplicate_database_identities"]], "duplicateApplicationIdentities": [list(row) for row in reconciliation["duplicate_application_identities"]], "installedApplicationInventoryCount": len(active_rows), "baselineApplicationInventoryCount": len(BASELINE_PROSPECT_ROWS), "preparedApplicationInventoryCount": len(PREPARED_PROSPECT_ROWS), "preparedExpansionMaterialized": prepared_materialized, "selectableProjectionCount": SELECTABLE_PROJECTION_IDENTITY_COUNT}

            cursor.execute("SELECT id, pick_number, round, current_team_id, original_team_id FROM public.draft_picks WHERE year=2026 ORDER BY pick_number")
            picks = cursor.fetchall()
            team_ids = {row[0] for row in teams}
            result["draftOrder2026"] = {"rows": len(picks), "uniqueIds": len({row[0] for row in picks}), "uniquePickNumbers": len({row[1] for row in picks}), "minimumPick": min((row[1] for row in picks), default=None), "maximumPick": max((row[1] for row in picks), default=None), "rounds": sorted({row[2] for row in picks}), "invalidTeamReferences": sum(row[3] not in team_ids or row[4] not in team_ids for row in picks)}

            cursor.execute("SELECT tc.table_name, kcu.column_name, ccu.table_name, ccu.column_name FROM information_schema.table_constraints tc JOIN information_schema.key_column_usage kcu ON tc.constraint_name=kcu.constraint_name AND tc.constraint_schema=kcu.constraint_schema JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name=tc.constraint_name AND ccu.constraint_schema=tc.constraint_schema WHERE tc.constraint_type='FOREIGN KEY' AND tc.table_schema='public'")
            foreign_keys = {tuple(row) for row in cursor.fetchall()}
            required_foreign_keys = {("draft_picks","current_team_id","teams","id"), ("draft_picks","original_team_id","teams","id"), ("mock_draft_picks","mock_draft_id","mock_drafts","id"), ("mock_draft_picks","player_id","players","id"), ("mock_draft_picks","team_id","teams","id"), ("mock_draft_picks","draft_pick_id","draft_picks","id"), ("mock_draft_picks","original_team_id","teams","id"), ("user_controlled_teams","mock_draft_id","mock_drafts","id"), ("user_controlled_teams","team_id","teams","id")}
            result["relationships"] = {"required": len(required_foreign_keys), "present": len(required_foreign_keys & foreign_keys), "missing": [".".join(item) for item in sorted(required_foreign_keys - foreign_keys)]}

            result["sessions"] = {"mockDrafts": scalar(cursor, "SELECT COUNT(*) FROM public.mock_drafts"), "mockDrafts2027": scalar(cursor, "SELECT COUNT(*) FROM public.mock_drafts WHERE year=2027"), "mockDraftPicks": scalar(cursor, "SELECT COUNT(*) FROM public.mock_draft_picks"), "orphanMockDraftPicks": scalar(cursor, "SELECT COUNT(*) FROM public.mock_draft_picks p LEFT JOIN public.mock_drafts d ON d.id=p.mock_draft_id LEFT JOIN public.draft_picks k ON k.id=p.draft_pick_id LEFT JOIN public.teams t ON t.id=p.team_id WHERE d.id IS NULL OR k.id IS NULL OR t.id IS NULL"), "orphanUserTeams": scalar(cursor, "SELECT COUNT(*) FROM public.user_controlled_teams u LEFT JOIN public.mock_drafts d ON d.id=u.mock_draft_id LEFT JOIN public.teams t ON t.id=u.team_id WHERE d.id IS NULL OR t.id IS NULL")}

            prospect_contract_valid = bool(result["prospects2027"]["allowedPreservedLegacyDifference"])
            result["contractComplete"] = bool(result["teams2026"]["rows"] == 32 and result["teams2026"]["uniqueIds"] == 32 and result["teams2026"]["uniqueNames"] == 32 and result["teams2026"]["identitySetMatch"] and prospect_contract_valid and result["prospects2027"]["uniqueIds"] == result["prospects2027"]["rows"] and result["prospects2027"]["uniqueIdentityTuples"] == result["prospects2027"]["rows"] and result["draftOrder2026"]["rows"] == 257 and result["draftOrder2026"]["uniqueIds"] == 257 and result["draftOrder2026"]["uniquePickNumbers"] == 257 and result["draftOrder2026"]["minimumPick"] == 1 and result["draftOrder2026"]["maximumPick"] == 257 and result["draftOrder2026"]["rounds"] == [1,2,3,4,5,6,7] and result["draftOrder2026"]["invalidTeamReferences"] == 0 and not result["relationships"]["missing"] and result["sessions"]["orphanMockDraftPicks"] == 0 and result["sessions"]["orphanUserTeams"] == 0)
    except psycopg2.Error as error:
        result["errors"].append(error.__class__.__name__)
    finally:
        if connection is not None:
            connection.close()
    return result

def main():
    host = required("LBHT_LOCAL_DATABASE_HOST")
    if host not in {"127.0.0.1", "localhost", "::1"}:
        raise RuntimeError("Refusing non-loopback database host")
    expected_database = required("LBHT_LOCAL_DATABASE_NAME")
    expected_user = required("LBHT_LOCAL_DATABASE_USER")
    options = {"host":host, "port":int(required("LBHT_LOCAL_DATABASE_PORT")), "user":expected_user, "password":required("LBHT_LOCAL_DATABASE_PASSWORD"), "connect_timeout":5, "application_name":"lbht-p27-local-preflight"}
    connection = psycopg2.connect(dbname=expected_database, **options)
    try:
        connection.set_session(readonly=True, autocommit=True)
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database(), current_user, COALESCE(inet_server_addr()::text,'local'), inet_server_port(), current_setting('search_path')")
            database, user, address, port, search_path = cursor.fetchone()
            cursor.execute("SELECT CASE WHEN to_regclass('public.alembic_version') IS NULL THEN NULL ELSE (SELECT version_num FROM public.alembic_version LIMIT 1) END")
            alembic_revision = cursor.fetchone()[0]
            if os.environ.get("LBHT_LOCAL_DATABASE_DISCOVERY", "").lower() == "true":
                cursor.execute("SELECT datname FROM pg_database WHERE datallowconn AND NOT datistemplate ORDER BY datname")
                databases = [row[0] for row in cursor.fetchall()]
            else:
                databases = [expected_database]
    finally:
        connection.close()
    if database != expected_database or user != expected_user:
        raise RuntimeError("Authenticated database identity does not match the requested identity")
    assessments = [inspect_database(candidate, options) for candidate in databases]
    print(json.dumps({"status":"authenticated", "database":database, "user":user, "serverAddress":address, "serverPort":port, "searchPath":search_path, "alembicRevision":alembic_revision, "candidateAssessments":assessments, "readOnlyPreflight":True}))

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print("Local database preflight failed: " + str(error), file=sys.stderr)
        raise SystemExit(2)
