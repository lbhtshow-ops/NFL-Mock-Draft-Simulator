"""
Establishes connection to the PostgreSQL database using SQLAlchemy.
"""


# Import necessary libraries
import os
from dotenv import load_dotenv
from sqlalchemy import URL, create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Load environment variables
load_dotenv()
LOCAL_DATABASE_MODE = os.getenv("LBHT_LOCAL_DATABASE_MODE", "").lower() == "true"
if LOCAL_DATABASE_MODE:
    local_values = {
        "username": os.getenv("LBHT_LOCAL_DATABASE_USER"),
        "password": os.getenv("LBHT_LOCAL_DATABASE_PASSWORD"),
        "host": os.getenv("LBHT_LOCAL_DATABASE_HOST"),
        "port": os.getenv("LBHT_LOCAL_DATABASE_PORT"),
        "database": os.getenv("LBHT_LOCAL_DATABASE_NAME"),
    }
    if local_values["host"] not in {"127.0.0.1", "localhost", "::1"}:
        raise ValueError("Local database mode requires a loopback database host")
    missing = [key for key, value in local_values.items() if not value]
    if missing:
        raise ValueError("Local database configuration is incomplete: " + ", ".join(missing))
    DATABASE_URL = URL.create(
        "postgresql+psycopg2",
        username=local_values["username"], password=local_values["password"],
        host=local_values["host"], port=int(local_values["port"]),
        database=local_values["database"],
    )
else:
    DATABASE_URL = os.getenv("DATABASE_URL")
    if not DATABASE_URL:
        raise ValueError("DATABASE_URL environment variable is not set")

# Optimize connection string for Supabase
if not LOCAL_DATABASE_MODE and "supabase" in DATABASE_URL:
    # Add connection parameters for better performance with Supabase
    if "?" not in DATABASE_URL:
        DATABASE_URL += "?"
    else:
        DATABASE_URL += "&"
    DATABASE_URL += "connect_timeout=10&application_name=nfl-mock-draft-simulator"

# Set up database engine, session, and base class for models
POOL_SIZE = 5
MAX_OVERFLOW = 10
CONNECTION_CAPACITY = POOL_SIZE + MAX_OVERFLOW  # the request gate (apps/request_gate.py) stays below this
engine = create_engine(
    DATABASE_URL,
    pool_size=POOL_SIZE,
    max_overflow=MAX_OVERFLOW,
    pool_pre_ping=True,
    pool_recycle=300,
    pool_timeout=30,
    echo=False,
    connect_args={
        "connect_timeout": 10,
        "application_name": "nfl-mock-draft-simulator",
    }
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()
