# import os
# import fastf1

# # Create cache folder
# os.makedirs("../cache", exist_ok=True)

# fastf1.Cache.enable_cache("../cache")

# print("Loading Monaco 2024 Race...")

# session = fastf1.get_session(2024, "Monaco", "R")
# session.load()

# results = session.results

# print(results.head())

# output_path = "data/bronze/monaco_2024_results.parquet"

# results.to_parquet(output_path)

# print(f"Saved to: {output_path}")

import os
import fastf1

# -----------------------------
# Cache Setup
# -----------------------------
cache_dir = "cache"
os.makedirs(cache_dir, exist_ok=True)

fastf1.Cache.enable_cache(cache_dir)

# -----------------------------
# Load Session
# -----------------------------
print("Loading Monaco 2024 Race...")

session = fastf1.get_session(2024, "Monaco", "R")
session.load()

# -----------------------------
# Get Results
# -----------------------------
results = session.results

print("\nFirst 5 Records:")
print(results.head())

# -----------------------------
# Bronze Layer Path
# -----------------------------
base_dir = os.path.dirname(os.path.abspath(__file__))

bronze_dir = os.path.join(
    base_dir,
    "data",
    "bronze"
)

os.makedirs(bronze_dir, exist_ok=True)

output_file = os.path.join(
    bronze_dir,
    "monaco_2024_results.parquet"
)

# -----------------------------
# Save Data
# -----------------------------
results.to_parquet(output_file)

print("\nData Saved Successfully!")
print(f"Location: {output_file}")