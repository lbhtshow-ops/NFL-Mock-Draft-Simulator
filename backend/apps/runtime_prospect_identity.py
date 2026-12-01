"""Shared 2027 application identity authorization and database reconciliation."""

from collections import Counter

INTERIOR_OFFENSIVE_LINE_POSITIONS = frozenset({"C", "OC", "IOL", "OG"})
GENERIC_OFFENSIVE_LINE_POSITION = "OL"

# Historical rows remain intact but do not receive runtime draftability.
PRESERVED_NON_DRAFTABLE_DATABASE_IDENTITIES = frozenset({
    ("Carter Smith", "QB", "Indiana"),
    ("Austin Siereveld", "OT", "Ohio State"),
})

# Qualification evidence supports only generic OL for Siereveld, so the
# application IOL projection is not allowed to reconcile to database OT.
UNRESOLVED_APPLICATION_IDENTITIES = frozenset({
    ("Austin Siereveld", "IOL", "Ohio State"),
})


def normalize_position(value):
    return str(value or "").strip().upper()


def positions_identity_compatible(database_position, application_position):
    """Return true only for exact or verified interior-line taxonomy matches."""
    database = normalize_position(database_position)
    application = normalize_position(application_position)
    if not database or not application:
        return False
    if database == application:
        return True
    if database == GENERIC_OFFENSIVE_LINE_POSITION or application == GENERIC_OFFENSIVE_LINE_POSITION:
        return False
    return database in INTERIOR_OFFENSIVE_LINE_POSITIONS and application in INTERIOR_OFFENSIVE_LINE_POSITIONS


def runtime_identity_matches(application_row, database_row):
    return (
        application_row.get("name") == database_row.get("name")
        and application_row.get("college") == database_row.get("college")
        and int(application_row.get("year", 0)) == int(database_row.get("year", 0))
        and positions_identity_compatible(database_row.get("position"), application_row.get("position"))
    )


def is_runtime_identity_authorized(application_row, database_row):
    application_tuple = (application_row.get("name"), application_row.get("position"), application_row.get("college"))
    database_tuple = (database_row.get("name"), database_row.get("position"), database_row.get("college"))
    return (
        application_tuple not in UNRESOLVED_APPLICATION_IDENTITIES
        and database_tuple not in PRESERVED_NON_DRAFTABLE_DATABASE_IDENTITIES
        and application_row.get("application_prospect_ref") == database_row.get("application_prospect_ref")
        and runtime_identity_matches(application_row, database_row)
    )


def reconcile_database_population(database_rows, application_rows):
    """Classify exact, taxonomy-compatible, preserved, missing, and conflicting rows."""
    database_rows = list(database_rows)
    application_rows = list(application_rows)
    database_tuples = [(row["name"], row["position"], row["college"]) for row in database_rows]
    application_tuples = [(row["name"], row["position"], row["college"]) for row in application_rows]
    duplicate_database = sorted(row for row, count in Counter(database_tuples).items() if count > 1)
    duplicate_application = sorted(row for row, count in Counter(application_tuples).items() if count > 1)
    matched_database = set(); matched_application = set(); compatible = []

    for application_index, application in enumerate(application_rows):
        candidates = [
            database_index for database_index, database in enumerate(database_rows)
            if database_index not in matched_database and runtime_identity_matches(application, database)
        ]
        if len(candidates) == 1:
            database_index = candidates[0]
            matched_database.add(database_index); matched_application.add(application_index)
            database = database_rows[database_index]
            if normalize_position(database["position"]) != normalize_position(application["position"]):
                compatible.append({
                    "database": (database["name"], database["position"], database["college"]),
                    "application": (application["name"], application["position"], application["college"]),
                    "taxonomy": "INTERIOR_OFFENSIVE_LINE",
                })

    missing = [application_tuples[index] for index in range(len(application_rows)) if index not in matched_application]
    extras = [database_tuples[index] for index in range(len(database_rows)) if index not in matched_database]
    unresolved_missing = sorted(row for row in missing if row in UNRESOLVED_APPLICATION_IDENTITIES)
    missing_authorized = sorted(row for row in missing if row not in UNRESOLVED_APPLICATION_IDENTITIES)
    preserved = sorted(row for row in extras if row in PRESERVED_NON_DRAFTABLE_DATABASE_IDENTITIES)
    unauthorized_extras = sorted(row for row in extras if row not in PRESERVED_NON_DRAFTABLE_DATABASE_IDENTITIES)

    return {
        "compatible_matches": compatible,
        "preserved_non_draftable": preserved,
        "unresolved_application_identities": unresolved_missing,
        "missing_authorized": missing_authorized,
        "unauthorized_extras": unauthorized_extras,
        "duplicate_database_identities": duplicate_database,
        "duplicate_application_identities": duplicate_application,
        "authorized_inventory_fully_present": not missing_authorized,
        "integrity_valid": not any((missing_authorized, unauthorized_extras, duplicate_database, duplicate_application)),
    }
