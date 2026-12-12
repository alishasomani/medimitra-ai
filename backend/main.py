
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError, URLError
import json
import re
import pymupdf

app = FastAPI(title="MediMitra AI Medicine Information API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "https://medimitra-ai.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def fetch_json(url):
    request = Request(
        url,
        headers={"User-Agent": "MediMitraAI/1.0"}
    )
    with urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


def clean_text(value):
    if not value:
        return []

    if isinstance(value, str):
        return [value.strip()] if value.strip() else []

    if isinstance(value, list):
        return [
            str(item).strip()
            for item in value
            if item and str(item).strip()
        ]

    return []


def get_rxnorm_ingredient(name):
    url = (
        "https://rxnav.nlm.nih.gov/REST/approximateTerm.json?"
        + urlencode({"term": name, "maxEntries": 10})
    )

    data = fetch_json(url)
    candidates = data.get("approximateGroup", {}).get("candidate", [])

    if not candidates:
        return None

    for candidate in candidates:
        if candidate.get("name", "").strip().lower() == name.strip().lower():
            return candidate

    return candidates[0]


def get_fda_label(ingredient_names):
    for ingredient in ingredient_names:
        query = (
            'openfda.generic_name:"'
            + ingredient.replace('"', "")
            + '"'
        )

        url = (
            "https://api.fda.gov/drug/label.json?"
            + urlencode({"search": query, "limit": 20})
        )

        try:
            data = fetch_json(url)

            for result in data.get("results", []):
                openfda = result.get("openfda", {})
                generic_names = openfda.get("generic_name", [])

                for generic_name in generic_names:
                    normalized = re.sub(
                        r"[^a-z0-9]+", "", generic_name.lower()
                    )
                    wanted = re.sub(
                        r"[^a-z0-9]+", "", ingredient.lower()
                    )

                    if normalized != wanted:
                        continue

                    return {
                        "uses": clean_text(
                            result.get("indications_and_usage")
                        ),
                        "warnings": clean_text(
                            result.get("warnings")
                            or result.get("warnings_and_cautions")
                        ),
                        "side_effects": clean_text(
                            result.get("adverse_reactions")
                        ),
                        "dosage_information": clean_text(
                            result.get("dosage_and_administration")
                        ),
                        "brand_names": openfda.get("brand_name", []),
                        "generic_names": generic_names,
                        "manufacturer": openfda.get(
                            "manufacturer_name", []
                        ),
                        "source": "US FDA drug label",
                    }

        except (HTTPError, URLError, TimeoutError, ValueError):
            continue

    return {
        "uses": [],
        "warnings": [],
        "side_effects": [],
        "dosage_information": [],
        "brand_names": [],
        "generic_names": [],
        "manufacturer": [],
        "source": None,
    }


@app.get("/")
def home():
    return {
        "message": "MediMitra AI Medicine Information API is running",
        "endpoints": [
            "/api/medicine-details?name=paracetamol",
            "/api/read-prescription",
        ],
    }


@app.get("/api/medicine-details")
def medicine_details(name: str):
    name = name.strip()

    if not name:
        raise HTTPException(
            status_code=400,
            detail="Please enter a medicine name."
        )

    try:
        candidate = get_rxnorm_ingredient(name)
    except (HTTPError, URLError, TimeoutError, ValueError):
        raise HTTPException(
            status_code=502,
            detail="Medicine matching service is temporarily unavailable."
        )

    if not candidate:
        return {
            "query": name,
            "medicine_names": [],
            "uses": [],
            "warnings": [],
            "side_effects": [],
            "dosage_information": [],
            "brand_names": [],
            "generic_names": [],
            "manufacturer": [],
            "sources": [],
            "notice": (
                "No matching medicine was found. Check the spelling "
                "or try the generic ingredient name."
            ),
        }

    rxcui = candidate.get("rxcui")
    matched_name = candidate.get("name") or name

    if rxcui:
        try:
            properties_url = (
                f"https://rxnav.nlm.nih.gov/REST/rxcui/"
                f"{rxcui}/properties.json"
            )
            properties = fetch_json(properties_url)
            matched_name = (
                properties.get("properties", {}).get("name") or matched_name
            )
        except (HTTPError, URLError, TimeoutError, ValueError):
            pass

    search_names = [matched_name, name]
    if name.lower() == "paracetamol":
        search_names.append("acetaminophen")

    label = get_fda_label(search_names)

    sources = [
        {
            "name": "RxNorm",
            "url": "https://www.nlm.nih.gov/research/umls/rxnorm/",
        }
    ]

    if label["source"]:
        sources.append({
            "name": "US FDA drug label",
            "url": "https://open.fda.gov/apis/drug/label/",
        })

    return {
        "query": name,
        "matched_ingredient": matched_name,
        "rxcui": rxcui,
        "medicine_names": [matched_name] if matched_name else [],
        "uses": label["uses"],
        "warnings": label["warnings"],
        "side_effects": label["side_effects"],
        "dosage_information": label["dosage_information"],
        "brand_names": label["brand_names"],
        "generic_names": label["generic_names"],
        "manufacturer": label["manufacturer"],
        "sources": sources,
        "notice": (
            "Information depends on available source data. US FDA labels "
            "may not represent every medicine sold in India. Do not use "
            "this information to choose or change a dose; consult a "
            "qualified healthcare professional."
        ),
    }


@app.post("/api/read-prescription")
async def read_prescription(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(
            status_code=400,
            detail="No file selected."
        )

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="For now, please upload a PDF prescription."
        )

    content = await file.read()

    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="PDF must be smaller than 10 MB."
        )

    try:
        with pymupdf.open(stream=content, filetype="pdf") as pdf:
            if len(pdf) > 20:
                raise HTTPException(
                    status_code=400,
                    detail="PDF must contain no more than 20 pages."
                )

            extracted_text = "\n".join(
                page.get_text() for page in pdf
            ).strip()

        if not extracted_text:
            return {
                "success": False,
                "filename": file.filename,
                "text": "",
                "message": (
                    "No selectable text was found. This may be a scanned "
                    "PDF; image OCR is not enabled yet."
                ),
            }

        return {
            "success": True,
            "filename": file.filename,
            "text": extracted_text,
            "message": "PDF text extracted successfully.",
            "notice": (
                "Extracted text may contain errors. Verify medicine names "
                "and instructions with a qualified healthcare professional."
            ),
        }

    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Could not read this PDF. Please try another file."
        )
    finally:
        await file.close()
