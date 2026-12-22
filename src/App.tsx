
import { useState } from "react";
import "./App.css";

const content = {
  en: {
    title: "Your health, better understood.",
    subtitle: "Meet MediMitra AI, your medicine information companion.",
    symptoms: "What symptoms are you experiencing?",
    hint: "Describe how you feel...",
    prescription: "Your prescription",
    upload: "Choose a prescription photo or PDF",
    button: "Review my information",
    note: "For information only. Always consult your doctor.",
    empty: "Please enter symptoms or select a prescription first.",
    tag: "YOUR PERSONAL HEALTH COMPANION",
  },
  gu: {
    title: "તમારું સ્વાસ્થ્ય, વધુ સારી રીતે સમજો.",
    subtitle: "મેડીમિત્ર AI — દવાઓની માહિતી માટે તમારો સાથી.",
    symptoms: "તમને કયા લક્ષણો અનુભવાય છે?",
    hint: "તમને કેવું લાગે છે તે જણાવો...",
    prescription: "તમારું પ્રિસ્ક્રિપ્શન",
    upload: "પ્રિસ્ક્રિપ્શનનો ફોટો અથવા PDF પસંદ કરો",
    button: "મારી માહિતી તપાસો",
    note: "માત્ર માહિતી માટે. હંમેશાં ડૉક્ટરની સલાહ લો.",
    empty: "કૃપા કરીને લક્ષણો લખો અથવા પ્રિસ્ક્રિપ્શન પસંદ કરો.",
    tag: "તમારો સ્વાસ્થ્ય માહિતી સાથી",
  },
  hi: {
    title: "अपने स्वास्थ्य को बेहतर समझें।",
    subtitle: "मेडीमित्र AI — दवाओं की जानकारी के लिए आपका साथी।",
    symptoms: "आपको कौन से लक्षण महसूस हो रहे हैं?",
    hint: "बताएँ कि आप कैसा महसूस कर रहे हैं...",
    prescription: "आपका प्रिस्क्रिप्शन",
    upload: "प्रिस्क्रिप्शन की फोटो या PDF चुनें",
    button: "मेरी जानकारी देखें",
    note: "केवल जानकारी के लिए। हमेशा डॉक्टर से सलाह लें।",
    empty: "कृपया लक्षण लिखें या प्रिस्क्रिप्शन चुनें।",
    tag: "आपका स्वास्थ्य जानकारी साथी",
  },
};

type Language = keyof typeof content;

type MedicineDetail = {
  name: string;
  matchedIngredient: string;
  description: string;
  uses: string[];
  warnings: string[];
  sideEffects: string[];
  dosageInformation: string[];
  brandNames: string[];
  genericNames: string[];
  manufacturer: string[];
  sources: { name: string; url: string }[];
  notice: string;
};

type MedicineApiResponse = {
  medicine?: string;
  ingredient?: string;
  matched_ingredient?: string;
  medicine_names?: unknown;
  message?: string;
  error?: string;
  uses?: unknown;
  warnings?: unknown;
  side_effects?: unknown;
  dosage?: unknown;
  dosage_information?: unknown;
  brand_names?: unknown;
  generic_names?: unknown;
  manufacturer?: unknown;
  sources?: { name: string; url: string }[];
  disclaimer?: string;
  notice?: string;
};

type RxCandidate = {
  name?: string;
  score?: string | number;
  rxcui?: string;
  tty?: string;
};

function toTextArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item != null)
      .map(String)
      .filter((item) => item.trim().length > 0);
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
}

// An empty base URL makes requests use the deployed website's own domain.
const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/$/, "");

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [symptoms, setSymptoms] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [medicineQuery, setMedicineQuery] = useState("");
  const [medicineResults, setMedicineResults] = useState<string[]>([]);
  const [medicineLoading, setMedicineLoading] = useState(false);
  const [medicineError, setMedicineError] = useState("");
  const [selectedMedicine, setSelectedMedicine] =
    useState<MedicineDetail | null>(null);

  const t = content[lang];

  async function searchMedicine() {
    const query = medicineQuery.trim();

    if (!query) {
      setMedicineError("Please enter a medicine name.");
      setMedicineResults([]);
      setSelectedMedicine(null);
      return;
    }

    setMedicineLoading(true);
    setMedicineError("");
    setMedicineResults([]);
    setSelectedMedicine(null);

    try {
      const url =
        "https://rxnav.nlm.nih.gov/REST/approximateTerm.json" +
        `?term=${encodeURIComponent(query)}&maxEntries=30`;

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error("Medicine search failed.");
      }

      const data = await response.json();

      const candidates: RxCandidate[] =
        data.approximateGroup?.candidate ?? [];

      const ranked = candidates
        .filter(
          (item) => typeof item.name === "string" && item.name.trim()
        )
        .map((item) => {
          const name = item.name!.trim();

          return {
            name,
            score: Number(item.score ?? 0),
            exactMatch: name.toLowerCase() === query.toLowerCase(),
            ingredientConcept: item.tty === "IN" || item.tty === "PIN",
            combination:
              name.includes("/") ||
              /\d/.test(name) ||
              /\[[^\]]+\]/.test(name),
          };
        })
        .sort((a, b) => {
          if (a.exactMatch !== b.exactMatch) {
            return Number(b.exactMatch) - Number(a.exactMatch);
          }

          if (a.ingredientConcept !== b.ingredientConcept) {
            return Number(b.ingredientConcept) - Number(a.ingredientConcept);
          }

          if (a.combination !== b.combination) {
            return Number(a.combination) - Number(b.combination);
          }

          return b.score - a.score;
        });

      const names = [
        ...new Set(ranked.map((item) => item.name)),
      ].slice(0, 10);

      setMedicineResults(names);

      if (!names.length) {
        setMedicineError(
          "No matching medicines found. Try a generic name."
        );
      }
    } catch {
      setMedicineError(
        "Could not connect to the medicine search database."
      );
    } finally {
      setMedicineLoading(false);
    }
  }

  async function openMedicineDetails(name: string) {
    setMedicineError("");

    setSelectedMedicine({
      name,
      matchedIngredient: "",
      description: "Loading medicine information...",
      uses: [],
      warnings: [],
      sideEffects: [],
      dosageInformation: [],
      brandNames: [],
      genericNames: [],
      manufacturer: [],
      sources: [],
      notice: "",
    });

    try {
      const response = await fetch(
        `${API_BASE}/api/medicine-details?name=${encodeURIComponent(name)}`
      );

      if (!response.ok) {
        throw new Error("Medicine details unavailable.");
      }

      const data: MedicineApiResponse = await response.json();

      if (data.error) {
        throw new Error(data.error);
      }

      const uses = toTextArray(data.uses);
      const warnings = toTextArray(data.warnings);
      const sideEffects = toTextArray(data.side_effects);
      const dosage = toTextArray(
        data.dosage_information ?? data.dosage
      );

      const medicineNames = toTextArray(data.medicine_names);

      const hasDetails =
        uses.length > 0 ||
        warnings.length > 0 ||
        sideEffects.length > 0 ||
        dosage.length > 0;

      setSelectedMedicine({
        name,
        matchedIngredient:
          data.matched_ingredient || data.ingredient || "",
        description:
          medicineNames.join(", ") ||
          data.message ||
          data.ingredient ||
          "Medicine information retrieved.",
        uses,
        warnings,
        sideEffects,
        dosageInformation: dosage,
        brandNames: toTextArray(data.brand_names),
        genericNames: toTextArray(data.generic_names),
        manufacturer: toTextArray(data.manufacturer),
        sources: Array.isArray(data.sources) ? data.sources : [],
        notice:
          data.notice ||
          data.disclaimer ||
          "Information may be incomplete. Consult a healthcare professional.",
      });

      if (!hasDetails) {
        setMedicineError(
          data.message ||
            "No verified clinical details were returned for this medicine."
        );
      }
    } catch (error) {
      setSelectedMedicine({
        name,
        matchedIngredient: "",
        description:
          error instanceof Error
            ? error.message
            : "Could not load medicine details.",
        uses: [],
        warnings: [],
        sideEffects: [],
        dosageInformation: [],
        brandNames: [],
        genericNames: [],
        manufacturer: [],
        sources: [],
        notice:
          "Do not use unavailable information to make treatment decisions.",
      });
    }
  }

  async function handleSubmit() {
    if (!symptoms.trim() && !file) {
      setMessage(t.empty);
      return;
    }

    if (!file) {
      setMessage(
        "Symptom analysis is not connected yet. Please upload a text-based PDF to test prescription reading."
      );
      return;
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setMessage(
        "Image prescription OCR is not enabled yet. Please upload a PDF containing selectable text."
      );
      return;
    }

    setLoading(true);
    setMessage("Reading your PDF...");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `${API_BASE}/api/read-prescription`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Could not read this PDF.");
      }

      if (data.success && data.text) {
        setMessage(
          `PDF text extracted successfully.\n\n${data.text}\n\nImportant: Please verify medicine names and instructions with your pharmacist or doctor. This is text extraction, not medical advice.`
        );

        const medicineMatch = data.text.match(
          /\b(paracetamol|acetaminophen|ibuprofen|aspirin|amoxicillin|azithromycin|cetirizine|metformin|pantoprazole|omeprazole)\b/i
        );

        if (medicineMatch) {
          void openMedicineDetails(medicineMatch[0]);
        }
      } else {
        setMessage(
          data.message ||
            "No selectable text was found. Scanned PDFs need OCR support."
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? `${error.message}\n\nThe online prescription endpoint may not be deployed yet.`
          : "Could not connect to the prescription service."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <nav className="navbar">
        <div className="logo">
          <span>✚</span> MediMitra AI
        </div>

        <select
          aria-label="Choose language"
          value={lang}
          onChange={(e) => {
            setLang(e.target.value as Language);
            setMessage("");
          }}
        >
          <option value="en">English</option>
          <option value="gu">ગુજરાતી</option>
          <option value="hi">हिंदी</option>
        </select>
      </nav>

      <section className="hero">
        <span className="tag">{t.tag}</span>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
        <div className="hero-symbol">✚</div>
      </section>

      <section className="form-card">
        <div className="medicine-search">
          <h2>💊 Search Medicine</h2>
          <p>Search medicine names in the RxNorm database.</p>

          <div className="medicine-search-row">
            <input
              value={medicineQuery}
              onChange={(e) => setMedicineQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void searchMedicine();
              }}
              placeholder="Enter medicine name..."
              aria-label="Medicine name"
            />

            <button
              type="button"
              onClick={() => void searchMedicine()}
              disabled={medicineLoading}
            >
              {medicineLoading ? "Searching..." : "Search"}
            </button>
          </div>

          {medicineError && (
            <p role="status" className="medicine-error">
              {medicineError}
            </p>
          )}

          {medicineResults.length > 0 && (
            <div>
              <h3>Search results</h3>
              <ul>
                {medicineResults.map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      className="medicine-result-button"
                      onClick={() => void openMedicineDetails(name)}
                    >
                      {name} <span>→</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selectedMedicine && (
            <section className="medicine-details" aria-live="polite">
              <h3>💊 Medicine Details</h3>
              <h4>{selectedMedicine.name}</h4>

              {selectedMedicine.matchedIngredient && (
                <p>
                  <strong>Matched ingredient:</strong>{" "}
                  {selectedMedicine.matchedIngredient}
                </p>
              )}

              <p>
                <strong>Database information:</strong>{" "}
                {selectedMedicine.description}
              </p>

              {(
                [
                  ["Uses", selectedMedicine.uses],
                  ["Warnings", selectedMedicine.warnings],
                  ["Side effects", selectedMedicine.sideEffects],
                  ["Dosage information", selectedMedicine.dosageInformation],
                ] as [string, string[]][]
              ).map(([heading, items]) => (
                <div key={heading}>
                  <h4>{heading}</h4>
                  {items.length ? (
                    items.map((item, i) => <p key={i}>{item}</p>)
                  ) : (
                    <p>
                      No information returned by the connected source. This
                      does not mean there are no risks.
                    </p>
                  )}
                </div>
              ))}

              {selectedMedicine.brandNames.length > 0 && (
                <p>
                  <strong>Brand names:</strong>{" "}
                  {selectedMedicine.brandNames.join(", ")}
                </p>
              )}

              {selectedMedicine.genericNames.length > 0 && (
                <p>
                  <strong>Generic names:</strong>{" "}
                  {selectedMedicine.genericNames.join(", ")}
                </p>
              )}

              {selectedMedicine.manufacturer.length > 0 && (
                <p>
                  <strong>Manufacturer:</strong>{" "}
                  {selectedMedicine.manufacturer.join(", ")}
                </p>
              )}

              {selectedMedicine.sources.length > 0 && (
                <>
                  <h4>Sources</h4>
                  <ul>
                    {selectedMedicine.sources.map((source) => (
                      <li key={source.url}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {source.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              <p className="disclaimer">{selectedMedicine.notice}</p>

              <button
                type="button"
                onClick={() => setSelectedMedicine(null)}
              >
                Close details
              </button>
            </section>
          )}
        </div>

        <h2>{t.symptoms}</h2>
        <textarea
          value={symptoms}
          onChange={(e) => {
            setSymptoms(e.target.value);
            setMessage("");
          }}
          placeholder={t.hint}
          rows={4}
        />

        <h2>{t.prescription}</h2>

        <label className="upload">
          <span className="upload-icon">↑</span>
          <span>{file ? file.name : t.upload}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setMessage("");
            }}
          />
        </label>

        <button
          className="main-button"
          onClick={() => void handleSubmit()}
          disabled={loading}
        >
          {loading ? "Processing..." : `${t.button} →`}
        </button>

        {message && (
          <div
            className="result"
            role="status"
            style={{
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {message}
          </div>
        )}

        <p className="disclaimer">ⓘ {t.note}</p>
      </section>

      <footer>MediMitra AI · Care through understanding</footer>
    </main>
  );
}
