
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
    result:
      "Demo successful! Your information was received locally. Medicine identification and medical analysis are coming soon.",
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
    result:
      "ડેમો સફળ! તમારી માહિતી ફક્ત આ પેજ પર તપાસવામાં આવી છે. દવાઓની ઓળખ અને વિશ્લેષણ ટૂંક સમયમાં ઉપલબ્ધ થશે.",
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
    result:
      "डेमो सफल! आपकी जानकारी केवल इस पेज पर जाँची गई है। दवाओं की पहचान और विश्लेषण जल्द उपलब्ध होंगे।",
    tag: "आपका स्वास्थ्य जानकारी साथी",
  },
};

type Language = keyof typeof content;

export default function App() {
  const [lang, setLang] = useState<Language>("en");
  const [symptoms, setSymptoms] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const t = content[lang];

  const [medicineQuery, setMedicineQuery] = useState("");
  const [medicineResults, setMedicineResults] = useState<string[]>([]);
  const [medicineLoading, setMedicineLoading] = useState(false);
  const [medicineError, setMedicineError] = useState("");

  async function searchMedicine() {
    const query = medicineQuery.trim();

    if (!query) {
      setMedicineError("Please enter a medicine name.");
      setMedicineResults([]);
      return;
    }

    setMedicineLoading(true);
    setMedicineError("");
    setMedicineResults([]);

    try {
      const response = await fetch(
        `https://rxnav.nlm.nih.gov/REST/drugs.json?name=${encodeURIComponent(query)}`
      );

      if (!response.ok) {
        throw new Error("Search failed");
      }

      const data = await response.json();
      const groups = data.drugGroup?.conceptGroup ?? [];

      const names: string[] = groups.flatMap(
        (group: { conceptProperties?: { name?: string }[] }) =>
          (group.conceptProperties ?? []).map(
            (item) => item.name ?? ""
          )
      );

      // Keep combination medicines such as Ultracet.
      const uniqueNames = Array.from(new Set(names.filter(Boolean)))
        .filter((name) => !name.startsWith("{") && !name.includes(" Pack"))
        .slice(0, 10);

      setMedicineResults(uniqueNames);

      if (uniqueNames.length === 0) {
        setMedicineError(
          "No matching medicines found. Try another name."
        );
      }
    } catch {
      setMedicineError(
        "Could not connect to the medicine database. Try again."
      );
    } finally {
      setMedicineLoading(false);
    }
  }

  function handleSubmit() {
    if (!symptoms.trim() && !file) {
      setMessage(t.empty);
      return;
    }

    setLoading(true);
    setMessage(t.result);
    setLoading(false);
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
          <p>Find medicine names from the RxNorm database.</p>

          <div className="medicine-search-row">
            <input
              type="text"
              value={medicineQuery}
              onChange={(e) => setMedicineQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") searchMedicine();
              }}
              placeholder="Enter medicine name..."
            />

            <button
              onClick={searchMedicine}
              disabled={medicineLoading}
            >
              {medicineLoading ? "Searching..." : "Search"}
            </button>
          </div>

          {medicineError && (
            <p role="status">{medicineError}</p>
          )}

          {medicineResults.length > 0 && (
            <ul>
              {medicineResults.map((name, index) => (
                <li key={`${name}-${index}`}>{name}</li>
              ))}
            </ul>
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
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? "Processing..." : `${t.button} →`}
        </button>

        {message && (
          <div className="result" role="status">
            {message}
          </div>
        )}

        <p className="disclaimer">ⓘ {t.note}</p>
      </section>

      <footer>
        MediMitra AI · Care through understanding
      </footer>
    </main>
  );
}
