
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from urllib.request import Request, urlopen
from urllib.parse import quote
from urllib.error import HTTPError, URLError
import json

app = FastAPI(title="MediMitra AI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://medimitra-ai.vercel.app"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
@app.get("/api")
def home():
    return {"message": "MediMitra AI API is running"}

@app.get("/api/medicine-details")
def medicine_details(name: str):
    aliases = {
        "paracetamol": "acetaminophen",
        "calpol": "acetaminophen",
        "tylenol": "acetaminophen",
    }
    search_name = aliases.get(name.lower(), name).lower()

    queries = [
        f'openfda.generic_name:"{search_name}"',
        f'openfda.brand_name:"{search_name}"',
    ]

    for query in queries:
        url = (
            "https://api.fda.gov/drug/label.json?search="
            + quote(query)
            + "&limit=1"
        )
        try:
            req = Request(
                url,
                headers={"User-Agent": "MediMitraAI/1.0"}
            )
            with urlopen(req, timeout=15) as response:
                data = json.loads(response.read().decode("utf-8"))

            item = data["results"][0]
            fda = item.get("openfda", {})

            return {
                "medicine": name,
                "ingredient": fda.get("generic_name", [name])[0],
                "uses": item.get("indications_and_usage", []),
                "warnings": item.get("warnings", []),
                "side_effects": item.get("adverse_reactions", []),
                "dosage": item.get("dosage_and_administration", []),
                "disclaimer": (
                    "Information only. Consult a healthcare professional."
                ),
            }

        except HTTPError as e:
            if e.code != 404:
                return {"error": "Medicine database temporarily unavailable."}
        except (URLError, TimeoutError, ValueError, KeyError, IndexError):
            return {"error": "Could not connect to the medicine database."}

    return {
        "medicine": name,
        "message": "No matching medicine information found."
    }
