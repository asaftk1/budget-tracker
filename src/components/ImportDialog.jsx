import { useEffect, useRef, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { FileSpreadsheet, Loader2, Tags, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import Bidi from './Bidi';
import { Button } from './ui/button';
import { ChoiceGroup } from './ui/choice';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { useToast } from './ui/toast';
import { useData } from '../contexts/DataContext';
import { loadMerchantCategoryMap, commitTransactions } from '../hooks/useTransactions';
import { checkImportFile, readAsBinary, IMPORT_FILE_ERRORS } from '../lib/importFile';
import { buildImportReport } from '../lib/importReport';
import { readStatement } from '../lib/importStatement';
import { splitSavedRows } from '../lib/savedRows';
import { monthOf } from '../lib/transactions';
import { cn } from '../lib/utils';
import { SOURCE, SOURCE_LABELS } from '../constants';

const CARDS = [SOURCE.MAX, SOURCE.ISRACARD].map((value) => ({ value, label: SOURCE_LABELS[value] }));

// Without a connection Firestore holds the write until there is one, and gives no answer meanwhile.
const SLOW_MS = 8000;
const SLOW_MESSAGE = 'עדיין אין תשובה מהשרת. הפעולות יישמרו כשהחיבור יחזור, כל עוד הדף נשאר פתוח.';

// Import a credit-card statement: choose the card and the file, see what happened. It starts over every
// time it is opened.
//   uncategorized   how many merchants have no category now
//   onCategorize()  go on to give them one
export default function ImportDialog({ open, onOpenChange, uncategorized = 0, onCategorize }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>ייבוא קובץ אשראי</DialogTitle></DialogHeader>
        <ImportForm onDone={() => onOpenChange(false)} uncategorized={uncategorized} onCategorize={onCategorize} />
      </DialogContent>
    </Dialog>
  );
}

function ImportForm({ onDone, uncategorized, onCategorize }) {
  const { getTransactions, loading, error: dataError } = useData();
  const showToast = useToast();
  const formRef = useRef(null);
  const [card, setCard] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(''); // what the import is doing now, empty when it is not running
  const [saving, setSaving] = useState(false); // the last part of it
  const [result, setResult] = useState(null); // see buildImportReport
  const busy = Boolean(progress);
  const failed = result?.tone === 'partial' || result?.tone === 'error';
  const canCategorize = result && !failed && uncategorized > 0;

  useEffect(() => {
    if (!saving) return undefined;
    const timer = setTimeout(() => setProgress(SLOW_MESSAGE), SLOW_MS);
    return () => clearTimeout(timer);
  }, [saving]);

  const chooseCard = (value) => {
    setCard(value);
    setError('');
  };

  const chooseFile = async (event) => {
    const input = event.target;
    const chosen = input.files?.[0];
    if (!chosen) return; // the file window was closed without a choice
    const problem = await checkImportFile(chosen);
    setFile(problem ? null : chosen);
    setError(problem ? IMPORT_FILE_ERRORS[problem] : '');
    input.value = ''; // the same file can be chosen again, after it was fixed
  };

  // Resolves to { problem }, a Hebrew message when nothing was written, or to { report }.
  const importFile = async () => {
    const user = getAuth().currentUser;
    if (!user) return { problem: 'צריך להתחבר שוב כדי לייבא.' };

    // Without the saved transactions every row would look new, and be written over what was edited.
    if (loading || dataError) return { problem: 'הפעולות השמורות עדיין לא נטענו, ולכן הקובץ לא יובא. כדאי לבדוק את החיבור ולנסות שוב.' };

    let merchantCategoryMap;
    try {
      merchantCategoryMap = await loadMerchantCategoryMap(user.uid);
    } catch (e) {
      console.error('Failed to load the saved categories of merchants', e);
      return { problem: 'אין חיבור לשרת, ולכן הקובץ לא יובא. כדאי לבדוק את החיבור ולנסות שוב.' };
    }

    let statement;
    let invalidAmount = 0;
    let zeroAmount = 0; // nothing was charged, such as a card fee that was waived: not worth a message
    try {
      const workbook = XLSX.read(await readAsBinary(file), { type: 'binary' });
      const options = { uid: user.uid, merchantCategoryMap };
      const onWarn = (code, detail) => {
        if (code === 'invalid-amount' && detail.rawAmount === 0) {
          zeroAmount += 1;
          return;
        }
        console.warn('Import:', code);
        if (code === 'invalid-amount') invalidAmount += 1;
      };
      statement = readStatement(workbook, { ...options, source: card, onWarn });

      if (statement.pending.length === 0 && invalidAmount === 0 && zeroAmount === 0) {
        const other = CARDS.find(({ value }) => value !== card);
        const isOther = readStatement(workbook, { ...options, source: other.value }).pending.length > 0;
        return {
          problem: isOther
            ? `בחרת ${SOURCE_LABELS[card]}, אבל הקובץ נראה כמו דף של ${other.label}. אפשר להחליף את הכרטיס למעלה ולייבא.`
            : `לא מצאנו בקובץ פעולות של ${SOURCE_LABELS[card]}. כדאי לוודא שזה דף הפירוט שהורדת מאתר חברת האשראי.`,
        };
      }
    } catch (e) {
      console.error('Failed to read the import file', e);
      return { problem: IMPORT_FILE_ERRORS.unreadable };
    }

    const { pending, emptySheets } = statement;
    const { fresh, existing } = splitSavedRows(pending, getTransactions());
    const months = [...new Set(fresh.map(({ data }) => monthOf(data)))].sort();
    let imported = 0;
    if (fresh.length > 0) {
      setProgress(`שומר ${fresh.length === 1 ? 'פעולה אחת' : `${fresh.length} פעולות`}…`);
      setSaving(true);
      imported = await commitTransactions(fresh);
    }
    return { report: buildImportReport({ imported, attempted: fresh.length, existing, months, invalidAmount, emptySheets }) };
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setProgress('קורא את הקובץ…');
    const { problem, report } = await importFile();
    setProgress('');
    setSaving(false);
    // The dialog may have been closed before the import was over. Then only say what happened.
    if (!formRef.current) showToast({ message: problem ?? report.lines[0] });
    else if (problem) setError(problem);
    else setResult(report);
  };

  const lines = result?.lines.map((line) => <p key={line}>{line}</p>);

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="mt-4 space-y-4">
      {!result && (
        <fieldset disabled={busy} className="space-y-4 disabled:opacity-60">
          <ChoiceGroup label="כרטיס" variant="segments" options={CARDS} value={card} onChange={chooseCard} />
          <FileField file={file} onChange={chooseFile} />
        </fieldset>
      )}

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {failed && <div role="alert" className="space-y-1 text-danger">{lines}</div>}
      {/* Always there: screen readers only announce changes inside a region they already know. */}
      <div role="status">
        {busy && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 size={18} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />{progress}
          </p>
        )}
        {result && !failed && <div className="space-y-1">{lines}</div>}
      </div>

      <div className="flex gap-3">
        {!result && (
          <Button type="submit" className="flex-1" disabled={!card || !file || busy}>
            <Upload size={18} aria-hidden="true" />{busy ? 'מייבא…' : 'ייבוא'}
          </Button>
        )}
        {failed && <Button type="button" className="flex-1" onClick={() => setResult(null)}>ניסיון נוסף</Button>}
        {canCategorize && (
          <Button type="button" className="flex-1" onClick={onCategorize}>
            <Tags size={18} aria-hidden="true" />סיווג {uncategorized === 1 ? 'בית עסק אחד' : `${uncategorized} בתי עסק`}
          </Button>
        )}
        {result && <Button type="button" variant={failed || canCategorize ? 'outline' : 'default'} className="flex-1" autoFocus={!failed} onClick={onDone}>סגור</Button>}
      </div>
    </form>
  );
}

// The real file field lies over the box, unseen, so a click, the keyboard and dropping a file on it all work.
function FileField({ file, onChange }) {
  return (
    <label className="relative block">
      <input type="file" accept=".xlsx" onChange={onChange} className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0" />
      <span
        className={cn(
          'flex min-h-16 items-center gap-3 rounded-control border px-3 py-2 text-sm transition-colors',
          'peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2',
          file ? 'border-primary bg-primary-soft' : 'border-dashed border-input bg-background peer-hover:bg-muted'
        )}
      >
        <FileSpreadsheet size={24} className={cn('shrink-0', file ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          {file
            ? <span className="flex"><Bidi className="truncate font-medium">{file.name}</Bidi></span>
            : <span className="block font-medium text-primary">בחירת קובץ</span>}
          <span className="block text-xs text-muted-foreground">{file ? 'לחיצה מחליפה את הקובץ' : 'קובץ ‎.xlsx‎ שהורדת מאתר חברת האשראי'}</span>
        </span>
      </span>
    </label>
  );
}
