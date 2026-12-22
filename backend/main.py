from fastapi import FastAPI, HTTPException
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError, URLError
import json

app = FastAPI(title="MediMitra AI API")


def fetch_json(url):
    req = Request(url, headers={"User-Agent": "MediMitraAI/1.0"})
    with urlopen(req, timeout=12) as response:
        return json.loads(response.read().decode("utf-8"))


@app.get("/")
@app.get("/api")
def home():
    return {"message": "MediMitra AI API is running"}


@app.get("/api/medicine-details")
@app.get("/medicine-details")
def medicine_details(name: str):
    name = name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Enter a medicine name.")

    try:
        url = "https://rxnav.nlm.nih.gov/REST/approximateTerm.json?" + urlencode({
            "term": name, "maxEntries": 5
        })
        data = fetch_json(url)
        candidates = data.get("approximateGroup", {}).get("candidate", [])

        if not candidates:
            return {
                "query": name,
                "medicine_names": [],
                "uses": [],
                "warnings": [],
                "side_effects": [],
                "dosage_information": [],
                "sources": [],
                "notice": "No matching medicine found. Check the spelling."
            }

        candidate = next(
            (c for c in candidates
             if c.get("name", "").lower() == name.lower()),
            candidates[0]
        )
        ingredient = candidate.get("name", name)
        search_names = [ingredient, name]
        if name.lower() == "paracetamol":
            search_names.append("acetaminophen")

        label = {}
        for term in search_names:
            query = 'openfda.generic_name:"' + term.replace('"', '') + '"'
            fda_url = "https://api.fda.gov/drug/label.json?" + urlencode({
                "search": query, "limit": 5
            })
            try:
                result = fetch_json(fda_url)
                if result.get("results"):
                    label = result["results"][0]
                    break
            except (HTTPError, URLError, TimeoutError, ValueError):
                continue

        def items(key):
            value = label.get(key, [])
            if isinstance(value, str):
                return [value] if value.strip() else []
            return value if isinstance(value, list) else []

        sources = [{
            "name": "RxNorm",
            "url": "https://www.nlm.nih.gov/research/umls/rxnorm/"
        }]
        if label:
            sources.append({
                "name": "US FDA drug label",
                "url": "https://open.fda.gov/apis/drug/label/"
            })

        return {
            "query": name,
            "matched_ingredient": ingredient,
            "rxcui": candidate.get("rxcui"),
            "medicine_names": [ingredient],
            "uses": items("indications_and_usage"),
            "warnings": items("warnings") or items("warnings_and_cautions"),
            "side_effects": items("adverse_reactions"),
            "dosage_information": items("dosage_and_administration"),
            "brand_names": label.get("openfda", {}).get("brand_name", []),
            "generic_names": label.get("openfda", {}).get("generic_name", []),
            "manufacturer": label.get("openfda", {}).get("manufacturer_name", []),
            "sources": sources,
            "notice": (
                "US FDA information may not represent every medicine sold "
                "in India. Verify medicine and dosage with a qualified "
                "healthcare professional."
            )
        }

    except (HTTPError, URLError, TimeoutError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Medicine information service is temporarily unavailable."
        )
