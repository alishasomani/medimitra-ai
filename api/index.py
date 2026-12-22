```python
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from urllib.request import Request, urlopen
from urllib.parse import quote
from urllib.error import HTTPError, URLError
import json
import io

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
                headers={"User-Agent": "MediMitraAI/1.0"},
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
                return {
                    "error": "Medicine database temporarily unavailable."
                }

        except (
            URLError,
            TimeoutError,
            ValueError,
            KeyError,
            IndexError,
        ):
            return {
                "error": "Could not connect to the medicine database."
            }

    return {
        "medicine": name,
        "message": "No matching medicine information found.",
    }


@app.post("/api/read-prescription")
async def read_prescription(file: UploadFile = File(...)):
    try:
        if not file.filename or not file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail="Please upload a PDF file.",
            )

        content = await file.read()

        if len(content) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="PDF must be smaller than 10 MB.",
            )

        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid PDF.",
            )

        import pypdf

        reader = pypdf.PdfReader(io.BytesIO(content))

        if len(reader.pages) > 20:
            raise HTTPException(
                status_code=400,
                detail="PDF must contain no more than 20 pages.",
            )

        extracted_pages = []

        for page in reader.pages:
            extracted_pages.append(page.extract_text() or "")

        extracted_text = "\n".join(extracted_pages).strip()

        if not extracted_text:
            return {
                "success": False,
                "text": "",
                "message": (
                    "No selectable text found. Scanned PDFs require OCR."
                ),
            }

        return {
            "success": True,
            "text": extracted_text,
            "pages": len(reader.pages),
            "message": "PDF text extracted successfully.",
        }

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"PDF error: {type(e).__name__}: {e}",
        )

    finally:
        await file.close()
```
