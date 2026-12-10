import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, MicOff, Plus, Trash2, Wand2 } from 'lucide-react';
import {
  QUALITY_PREFERENCES,
  formatBDT,
  type CatalogProduct,
  type CatalogUnit,
  type GroceryCategory,
  type MarketListItem,
} from '../shared/types';

interface VoiceOrderPanelProps {
  products: CatalogProduct[];
  onAddParsedItems: (items: MarketListItem[]) => void;
}

interface ParsedDraft {
  id: string;
  matchedProduct?: CatalogProduct;
  name: string;
  nameBn?: string;
  category: GroceryCategory;
  unit: CatalogUnit;
  quantity: number;
  unitEstimatedPrice: number;
  isCustom: boolean;
}

// Convert Bengali digits & common Bengali number words into ASCII numbers
const BN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const WORD_NUMBERS: Record<string, number> = {
  half: 0.5,
  আধা: 0.5,
  অর্ধেক: 0.5,
  এক: 1,
  one: 1,
  দুই: 2,
  two: 2,
  তিন: 3,
  three: 3,
  চার: 4,
  four: 4,
  পাঁচ: 5,
  five: 5,
  ছয়: 6,
  six: 6,
  দেড়: 1.5,
  আড়াই: 2.5,
};

// Phonetic & Bengali synonyms to boost Dhaka bazar voice matching
const KEYWORD_SYNONYMS: { regex: RegExp; target: string }[] = [
  { regex: /পেঁয়াজ|পেয়াজ|peyaj|piyaj|onion/i, target: 'onion' },
  { regex: /আলু|alu|aloo|potato/i, target: 'potato' },
  { regex: /টমেটো|tomato/i, target: 'tomato' },
  { regex: /কাঁচা\s*মরিচ|মরিচ|morich|chili|chilli/i, target: 'chili' },
  { regex: /রসুন|roshun|garlic/i, target: 'garlic' },
  { regex: /আদা|ada|ginger/i, target: 'ginger' },
  { regex: /রুই|rui|rohu/i, target: 'rui' },
  { regex: /ইলিশ|ilish|hilsha|hilsa/i, target: 'hilsha' },
  { regex: /তেলাপিয়া|তেলাপিয়া|tilapia/i, target: 'tilapia' },
  { regex: /পাঙ্গাস|pangas/i, target: 'pangas' },
  { regex: /ডিম|dim|egg/i, target: 'egg' },
  { regex: /মুরগি|ব্রয়লার|broiler|chicken/i, target: 'chicken' },
  { regex: /সোনালী|sonali/i, target: 'sonali' },
  { regex: /গরু|গরুর|beef/i, target: 'beef' },
  { regex: /খাসি|mutton/i, target: 'mutton' },
  { regex: /চাল|মিনিকেট|miniket|rice/i, target: 'miniket' },
  { regex: /ডাল|মসুর|dal|lentil/i, target: 'lentil' },
  { regex: /সরিষা|সরিষার|mustard/i, target: 'mustard' },
  { regex: /সয়াবিন|সয়াবিন|soybean|tel|তেল/i, target: 'oil' },
  { regex: /দুধ|dudh|milk/i, target: 'milk' },
  { regex: /কলা|kola|banana/i, target: 'banana' },
  { regex: /আপেল|apple/i, target: 'apple' },
  { regex: /বেগুন|begun|brinjal|eggplant/i, target: 'brinjal' },
  { regex: /শসা|shosha|cucumber/i, target: 'cucumber' },
  { regex: /লাউ|lau|gourd/i, target: 'gourd' },
  { regex: /পালং|শাক|spinach/i, target: 'spinach' },
];

function normalizeTranscript(raw: string): string {
  return raw.replace(/[০-৯]/g, (ch) => BN_DIGITS[ch] ?? ch);
}

function parseVoiceTranscript(raw: string, products: CatalogProduct[]): ParsedDraft[] {
  const cleaned = normalizeTranscript(raw).trim();
  if (!cleaned) return [];

  // Split by comma, Bangla dari, newline, "and", "এবং", "আর"
  const chunks = cleaned
    .split(/[,।\n;]+|\s+(?:and|এবং|আর|plus)\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  return chunks.map((chunk, idx) => {
    let working = chunk;
    let quantity = 1;
    let detectedUnit: CatalogUnit | null = null;

    // Extract leading or inline number
    const numMatch = working.match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      quantity = Math.max(0.5, Number(numMatch[1]));
      working = working.replace(numMatch[0], ' ');
    } else {
      for (const [word, val] of Object.entries(WORD_NUMBERS)) {
        const re = new RegExp(`(^|\\s)${word}(\\s|$)`, 'i');
        if (re.test(working)) {
          quantity = val;
          working = working.replace(re, ' ');
          break;
        }
      }
    }

    // Detect unit
    if (/500\s*(?:gm|g|গ্রাম)|আধা\s*কেজি|half\s*kg/i.test(chunk)) {
      detectedUnit = '500 GM';
      if (quantity === 500 || quantity === 0.5) quantity = 1;
      working = working.replace(/500\s*(?:gm|g|গ্রাম)|আধা\s*কেজি|half\s*kg/gi, ' ');
    } else if (/250\s*(?:gm|g|গ্রাম)/i.test(chunk)) {
      detectedUnit = '500 GM';
      if (quantity === 250 || quantity === 1) quantity = 0.5;
      working = working.replace(/250\s*(?:gm|g|গ্রাম)/gi, ' ');
    } else if (/(?:kg|কেজি|কিলো)/i.test(working)) {
      detectedUnit = 'KG';
      working = working.replace(/(?:kg|কেজি|কিলো)/gi, ' ');
    } else if (/(?:dozen|ডজন)/i.test(working)) {
      detectedUnit = 'Dozen';
      working = working.replace(/(?:dozen|ডজন)/gi, ' ');
    } else if (/(?:liter|litre|লিটার)/i.test(working)) {
      detectedUnit = 'Liter';
      working = working.replace(/(?:liter|litre|লিটার)/gi, ' ');
    } else if (/(?:piece|pcs|পিস|টা|টি)/i.test(working)) {
      detectedUnit = 'Piece';
      working = working.replace(/(?:piece|pcs|পিস|টা|টি)/gi, ' ');
    } else if (/(?:pack|প্যাকেট|packet)/i.test(working)) {
      detectedUnit = 'Pack';
      working = working.replace(/(?:pack|প্যাকেট|packet)/gi, ' ');
    } else if (/(?:bundle|bunch|আঁটি|আটি)/i.test(working)) {
      detectedUnit = 'Bunch';
      working = working.replace(/(?:bundle|bunch|আঁটি|আটি)/gi, ' ');
    }

    const itemText = working.replace(/\s+/g, ' ').trim() || chunk;
    const lowerText = itemText.toLowerCase();

    // Try direct match against catalog English or Bengali names
    let matched: CatalogProduct | undefined = products.find(
      (p) =>
        p.nameEn.toLowerCase().includes(lowerText) ||
        lowerText.includes(p.nameEn.toLowerCase()) ||
        (p.nameBn && (p.nameBn.includes(itemText) || itemText.includes(p.nameBn)))
    );

    // Try Dhaka phonetic/Bengali synonym lookup
    if (!matched) {
      for (const syn of KEYWORD_SYNONYMS) {
        if (syn.regex.test(chunk)) {
          matched = products.find((p) => p.nameEn.toLowerCase().includes(syn.target));
          if (matched) break;
        }
      }
    }

    if (matched) {
      return {
        id: `voice-${idx}-${matched.id}`,
        matchedProduct: matched,
        name: matched.nameEn,
        nameBn: matched.nameBn,
        category: matched.category,
        unit: detectedUnit || matched.unit,
        quantity,
        unitEstimatedPrice: matched.estimatedPrice,
        isCustom: false,
      };
    }

    return {
      id: `voice-custom-${idx}-${Date.now()}`,
      name: itemText,
      category: 'Other',
      unit: detectedUnit || 'KG',
      quantity,
      unitEstimatedPrice: 100,
      isCustom: true,
    };
  });
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceOrderPanel({ products, onAddParsedItems }: VoiceOrderPanelProps) {
  const [lang, setLang] = useState<'bn-BD' | 'en-US'>('bn-BD');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [removedIds, setRemovedIds] = useState<Set<string>>(new Set());
  const recRef = useRef<BrowserSpeechRecognition | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const parsedItems = useMemo(
    () => parseVoiceTranscript(transcript, products).filter((it) => !removedIds.has(it.id)),
    [transcript, products, removedIds]
  );

  const toggleListening = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as Record<string, new () => BrowserSpeechRecognition>;
    const SpeechCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceError(
        'Live microphone dictation is not supported in this browser. Type or paste your Bangla/English grocery list below!'
      );
      return;
    }

    setVoiceError(null);
    setRemovedIds(new Set());
    try {
      const rec = new SpeechCtor();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0].transcript);
        }
        setTranscript(parts.join(', '));
      };
      rec.onerror = (ev) => {
        setVoiceError(
          ev.error === 'not-allowed'
            ? 'Microphone permission denied. You can still type your list in Bangla or English below.'
            : `Voice recognition stopped (${ev.error}). Try speaking again or type below.`
        );
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setVoiceError('Could not start microphone. Type your Bangla/English list directly below.');
      setListening(false);
    }
  };

  const handleConfirmAdd = () => {
    if (parsedItems.length === 0) return;
    const mapped: MarketListItem[] = parsedItems.map((p, i) => ({
      id: `vml-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      productId: p.matchedProduct?.id,
      name: p.name,
      nameBn: p.nameBn,
      category: p.category,
      unit: p.unit,
      unitEstimatedPrice: p.unitEstimatedPrice,
      quantity: p.quantity,
      qualityPreference: QUALITY_PREFERENCES[0],
      customNote: '',
      isCustom: p.isCustom,
    }));
    onAddParsedItems(mapped);
    setTranscript('');
    setRemovedIds(new Set());
  };

  return (
    <div className="mt-6 bg-white border border-[#009A3E]/35 rounded-xl p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#064E27] inline-flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#009A3E]" />
            Voice Ordering <span className="font-bn text-sm font-medium text-[#009A3E]">(মুখে বলে বাজারের তালিকা তৈরি করুন)</span>
          </h2>
          <p className="text-xs text-[#064E27]/65 mt-0.5">
            Speak naturally in Bangla or English (e.g. “২ কেজি দেশি পেঁয়াজ, ১ কেজি রুই মাছ, ১ ডজন ডিম”) and we’ll match today’s market prices automatically.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 bg-[#F4FAF2] border border-[#064E27]/12 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setLang('bn-BD')}
              className={`px-2.5 py-1.5 rounded-md font-bn font-semibold cursor-pointer ${
                lang === 'bn-BD' ? 'bg-[#064E27] text-white' : 'text-[#064E27]/70'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang('en-US')}
              className={`px-2.5 py-1.5 rounded-md font-semibold cursor-pointer ${
                lang === 'en-US' ? 'bg-[#064E27] text-white' : 'text-[#064E27]/70'
              }`}
            >
              English
            </button>
          </div>

          <button
            type="button"
            onClick={toggleListening}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg min-h-[38px] cursor-pointer transition-colors ${
              listening
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#009A3E] hover:bg-[#007B32] text-white'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {listening ? 'Stop Listening' : speechSupported ? 'Start Speaking' : 'Try Voice'}
          </button>
        </div>
      </div>

      {voiceError && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {voiceError}
        </p>
      )}

      <div className="space-y-2">
        <textarea
          rows={2}
          value={transcript}
          onChange={(e) => {
            setTranscript(e.target.value);
            setRemovedIds(new Set());
          }}
          placeholder={
            lang === 'bn-BD'
              ? 'বলুন অথবা লিখুন: ২ কেজি দেশি পেঁয়াজ, ১ কেজি রুই মাছ, ১ ডজন ডিম, ২ কেজি আলু...'
              : 'Speak or type: 2 kg deshi onion, 1 kg rui fish, 1 dozen farm eggs, 2 kg potato...'
          }
          className="w-full px-3.5 py-2.5 text-sm font-bn bg-[#F4FAF2] border border-[#064E27]/15 rounded-lg focus:outline-none focus:border-[#009A3E]"
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#064E27]/65">
          <span>Quick example:</span>
          <button
            type="button"
            onClick={() =>
              setTranscript('২ কেজি দেশি পেঁয়াজ, ২ কেজি আলু, ১ কেজি রুই মাছ, ১ ডজন ডিম')
            }
            className="font-bn text-[#009A3E] hover:underline cursor-pointer"
          >
            “২ কেজি দেশি পেঁয়াজ, ২ কেজি আলু, ১ কেজি রুই মাছ, ১ ডজন ডিম”
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() =>
              setTranscript('2 kg potato, 1 kg broiler chicken, 1 liter mustard oil, 500 gm tomato')
            }
            className="text-[#009A3E] hover:underline cursor-pointer"
          >
            “2 kg potato, 1 kg broiler chicken, 1 liter mustard oil”
          </button>
        </div>
      </div>

      {parsedItems.length > 0 && (
        <div className="pt-3 border-t border-[#064E27]/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#064E27] inline-flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#FF6B00]" />
              Detected {parsedItems.length} Grocery Item(s)
            </p>
            <button
              type="button"
              onClick={handleConfirmAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#FF6B00] hover:bg-[#D95A00] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add All to My Market List
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {parsedItems.map((it) => (
              <div
                key={it.id}
                className="p-3 rounded-lg bg-[#F4FAF2] border border-[#064E27]/10 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#064E27] truncate">
                    {it.name}
                    {it.nameBn ? <span className="font-bn font-normal text-[#009A3E]"> · {it.nameBn}</span> : null}
                  </p>
                  <p className="font-mono text-[11px] text-[#064E27]/70 tabular-nums">
                    {it.quantity} {it.unit} · Est. {formatBDT(it.unitEstimatedPrice * it.quantity)}
                    {it.isCustom ? ' (Custom)' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${it.name}`}
                  onClick={() => setRemovedIds((prev) => new Set(prev).add(it.id))}
                  className="p-1 text-red-700 hover:bg-red-50 rounded cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
