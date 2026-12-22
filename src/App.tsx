import { useState } from "react";
import "./App.css";

const content = {
  en: {
    title: "Your health, better understood.",
    subtitle: "Meet MediMitra AI, your medicine information companion.",
    symptoms: "What symptoms are you experiencing?",
    hint: "Describe how you feel...",
    prescription: "Your prescription",
    upload: "Choose a prescription PDF",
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
    upload: "પ્રિસ્ક્રિપ્શન PDF પસંદ કરો",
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
    upload: "प्रिस्क्रिप्शन PDF चुनें",
    button: "मेरी जानकारी देखें",
    note: "केवल जानकारी के लिए। हमेशा डॉक्टर से सलाह लें।",
    empty: "कृपया लक्षण लिखें या प्रिस्क्रिप्शन चुनें।",
    tag: "आपका स्वास्थ्य जानकारी साथी",
  },
};

type Language = keyof typeof content;

type MedicineDetail = {
  name: string;
  ingredient: string;
  uses: string[];
  warnings: string[];
  sideEffects: string[];
  dosage: string[];
  disclaimer: string;
};

type ApiMedicine = {
  medicine?: string;
  ingredient?: string;
  uses?: unknown;
  warnings?: unknown;
  side_effects?: unknown;
  dosage?: unknown;
  disclaimer?: string;
  message?: string;
  error?: string;
};

type PrescriptionResponse = {
  success?: boolean;
  text?: string;
  pages?: number;
  message?: string;
  detail?: string;
};

function toTextArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item != null)
      .map((item) => String(item).trim())
      .filter(Boolean);
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
}

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/$/, "");

async function readResponse<T>(response: Response): Promise<T> {
  const text = await response.text();

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      `Server returned an invalid response (HTTP ${response.status}): ` +
        text.trim().slice(0, 180)
    );
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [symptoms, setSymptoms] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [prescriptionText, setPrescriptionText] = useState("");

  const [medicineQuery, setMedicineQuery] = useState("");
  const [medicineLoading, setMedicineLoading] = useState(false);
  const [medicineError, setMedicineError] = useState("");
  const [medicine, setMedicine] = useState<MedicineDetail | null>(null);

  const t = content[lang];

  async function reviewInformation() {
    if (!symptoms.trim() && !file) {
      setMessage(t.empty);
      return;
    }

    setLoading(true);
    setMessage("");
    setPrescriptionText("");

    try {
      if (file) {
        if (!file.name.toLowerCase().endsWith(".pdf")) {
          throw new Error("Please select a PDF prescription.");
        }

        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch(
          `${API_BASE}/api/read-prescription`,
          {
            method: "POST",
            body: formData,
          }
        );

        const data = await readResponse<PrescriptionResponse>(response);

        if (!response.ok) {
          throw new Error(
            data.detail || data.message || `Upload failed (${response.status}).`
          );
        }

        if (!data.success || !data.text?.trim()) {
          throw new Error(
            data.message || "No selectable text was found in this PDF."
          );
        }

        setPrescriptionText(data.text);
        setMessage(
          `Prescription text extracted successfully (${data.pages ?? 1} page(s)).`
        );
      } else {
        setMessage(
          "Your symptoms have been entered. MediMitra AI does not diagnose conditions or prescribe medicines."
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  async function searchMedicine() {
    const query = medicineQuery.trim();

    if (!query) {
      setMedicineError("Please enter a medicine name.");
      setMedicine(null);
      return;
    }

    setMedicineLoading(true);
    setMedicineError("");
    setMedicine(null);

    try {
      const url =
        `${API_BASE}/api/medicine-details?name=` +
        encodeURIComponent(query);

      const response = await fetch(url);
      const data = await readResponse<ApiMedicine>(response);

      if (!response.ok) {
        throw new Error(
          data.error || data.message || `Search failed (${response.status}).`
        );
      }

      if (data.error) {
        throw new Error(data.error);
      }

      if (
        !data.ingredient &&
        !data.uses &&
        !data.warnings &&
        !data.side_effects
      ) {
        throw new Error(
          data.message || "No medicine details were found for this name."
        );
      }

      setMedicine({
        name: data.medicine || query,
        ingredient: data.ingredient || "Not listed",
        uses: toTextArray(data.uses),
        warnings: toTextArray(data.warnings),
        sideEffects: toTextArray(data.side_effects),
        dosage: toTextArray(data.dosage),
        disclaimer:
          data.disclaimer ||
          "Information only. Consult a qualified healthcare professional.",
      });
    } catch (error) {
      setMedicineError(
        error instanceof Error
          ? error.message
          : "Could not load medicine information."
      );
    } finally {
      setMedicineLoading(false);
    }
  }

  return (
    <main className="app-container">
      <header className="app-header">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">✚</div>
          <div>
            <h2>MediMitra AI</h2>
            <p>{t.tag}</p>
          </div>
        </div>

        <label className="language-select">
          <span className="sr-only">Language</span>
          <select
            value={lang}
            onChange={(event) =>
              setLang(event.target.value as Language)
            }
          >
            <option value="en">English</option>
            <option value="gu">ગુજરાતી</option>
            <option value="hi">हिन्दी</option>
          </select>
        </label>
      </header>

      <section className="hero">
        <span className="eyebrow">{t.tag}</span>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </section>

      <section className="panel">
        <h2>{t.symptoms}</h2>
        <textarea
          value={symptoms}
          onChange={(event) => setSymptoms(event.target.value)}
          placeholder={t.hint}
          rows={4}
        />

        <div className="section-divider" />

        <h2>{t.prescription}</h2>
        <p className="muted">
          {t.upload}. Text-based PDFs are supported; scanned PDFs need OCR.
        </p>

        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setMessage("");
            setPrescriptionText("");
          }}
        />

        {file && (
          <p className="file-selected">
            Selected: {file.name}
          </p>
        )}

        <button
          className="primary-button"
          onClick={reviewInformation}
          disabled={loading}
          type="button"
        >
          {loading ? "Please wait..." : t.button}
        </button>

        {message && (
          <div className="status-message" role="status">
            {message}
          </div>
        )}

        {prescriptionText && (
          <div className="result-box">
            <h3>Extracted prescription text</h3>
            <pre>{prescriptionText}</pre>
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                void navigator.clipboard
                  .writeText(prescriptionText)
                  .then(() => setMessage("Prescription text copied."))
                  .catch(() =>
                    setMessage("Could not copy text. Please select it manually.")
                  );
              }}
            >
              Copy extracted text
            </button>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>Medicine information</h2>
        <p className="muted">
          Search a medicine to view available database information.
        </p>

        <form
          className="medicine-search"
          onSubmit={(event) => {
            event.preventDefault();
            void searchMedicine();
          }}
        >
          <input
            type="text"
            value={medicineQuery}
            onChange={(event) => setMedicineQuery(event.target.value)}
            placeholder="Enter medicine name (e.g. paracetamol)"
          />
          <button
            type="submit"
            className="primary-button"
            disabled={medicineLoading}
          >
            {medicineLoading ? "Searching..." : "Search medicine"}
          </button>
        </form>

        {medicineError && (
          <div className="status-message error" role="alert">
            {medicineError}
          </div>
        )}

        {medicine && (
          <div className="medicine-result">
            <h3>{medicine.name}</h3>
            <p>
              <strong>Active ingredient:</strong> {medicine.ingredient}
            </p>

            <h4>Uses</h4>
            {medicine.uses.length ? (
              <ul>{medicine.uses.map((item, i) => <li key={i}>{item}</li>)}</ul>
            ) : <p className="muted">No uses information returned.</p>}

            <h4>Warnings</h4>
            {medicine.warnings.length ? (
              <ul>{medicine.warnings.map((item, i) => <li key={i}>{item}</li>)}</ul>
            ) : <p className="muted">No warnings information returned.</p>}

            <h4>Side effects</h4>
            {medicine.sideEffects.length ? (
              <ul>{medicine.sideEffects.map((item, i) => <li key={i}>{item}</li>)}</ul>
            ) : <p className="muted">No side-effect information returned.</p>}

            <h4>Dosage information</h4>
            {medicine.dosage.length ? (
              <ul>{medicine.dosage.map((item, i) => <li key={i}>{item}</li>)}</ul>
            ) : <p className="muted">No dosage information returned.</p>}

            <p className="disclaimer">{medicine.disclaimer}</p>
          </div>
        )}
      </section>

      <footer className="app-footer">
        <p>{t.note}</p>
        <p>
          MediMitra AI provides educational information only. It does not
          diagnose diseases or replace a doctor or pharmacist.
        </p>
      </footer>
    </main>
  );
}
