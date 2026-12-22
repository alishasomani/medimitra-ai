```tsx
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

type PrescriptionApiResponse = {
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
      .map(String)
      .filter((item) => item.trim().length > 0);
  }

  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }

  return [];
}

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || ""
).replace(/\/$/, "");

async function readJsonResponse<T>(response: Response): Promise<T> {
  const responseText = await response.text();

  try {
    return JSON.parse(responseText) as T;
  } catch {
    const preview = responseText.trim().slice(0, 180);

    throw new Error(
      `Server returned a non-JSON response (HTTP ${response.status}). ` +
        `Response: ${preview || "(empty response)"}`
    );
  }
}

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

      const data = await readJsonResponse<{
        approximateGroup?: { candidate?: RxCandidate[] };
      }>(response);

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
            return Number(b.
