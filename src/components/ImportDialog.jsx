import { useState } from 'react';
import { getAuth } from 'firebase/auth';
import { ArrowRight, CreditCard, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { loadMerchantCategoryMap, commitTransactions } from '../hooks/useTransactions';
import { parseIsracardSheet, parseMaxSheet } from '../lib/statementParsers';
import { buildTransactionId } from '../lib/transactionId';
import { buildImportReport } from '../lib/importReport';
import { checkImportFile, IMPORT_FILE_ERRORS } from '../lib/importFile';
import { devLog } from '../lib/devLog';
import { SOURCE } from '../constants';

// Import a credit-card statement: choose the card, choose the file, see what happened. It starts over
// every time it is opened.
export default function ImportDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ייבוא קובץ לפי סוג כרטיס</DialogTitle>
        </DialogHeader>
        <ImportForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ImportForm({ onDone }) {
  const [cardType, setCardType] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  // Hebrew message for a rejected or unreadable file ('' when none).
  const [importError, setImportError] = useState('');
  // Outcome of the import: { tone, lines } or null.
  const [importResult, setImportResult] = useState(null);

  // Maps parser warning codes to console messages.
  const warnImport = (code, detail) => {
    switch (code) {
      case 'isracard-missing-header':
        console.warn('לא נמצא חודש חיוב בכותרת של ישראכרט');
        break;
      case 'isracard-invalid-header':
        console.warn('כותרת חודש/שנה לא תקינה בישראכרט:', detail);
        break;
      case 'isracard-no-posting-date':
        console.warn('לא הצלחנו לחשב תאריך שיוך לישראכרט:', detail);
        break;
      case 'max-no-posting-date':
        console.warn('⚠️ לא הצלחנו לחשב תאריך שיוך ל-MAX:', detail);
        break;
      case 'invalid-amount':
        console.warn('Skipped a row with an invalid amount:', detail);
        break;
      default:
        break;
    }
  };

  const handleFileSelection = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    setImportError('');
    if (!file) return;

    // Reject by size and type before the file is read or parsed.
    const problem = await checkImportFile(file);
    if (problem) {
      setSelectedFile(null);
      setImportError(IMPORT_FILE_ERRORS[problem]);
      input.value = '';
      return;
    }
    setSelectedFile(file);
    devLog('Selected file:', file.name);
  };

  const handleProcessImport = () => {
    devLog('📥 ייבוא התחיל...');
    if (!selectedFile) return;

    const reader = new FileReader();

    reader.onload = async (evt) => {
      const auth = getAuth();
      const user = auth.currentUser;
      if (!user) {
        console.error('❌ אין משתמש מחובר');
        return;
      }

      const data = evt.target.result;
      // A corrupt or unsupported file must not fail silently: report it in the dialog.
      const failRead = (err) => {
        console.error('Failed to read the import file', err);
        setSelectedFile(null);
        setImportError(IMPORT_FILE_ERRORS.unreadable);
      };

      let workbook;
      try {
        workbook = XLSX.read(data, { type: 'binary' });
      } catch (err) {
        failRead(err);
        return;
      }

      let total = 0;
      // Counts for the result message. Only the parser's own 'invalid-amount' warning means a skipped row.
      let invalidAmount = 0;
      let emptySheets = 0;
      const failedChunks = { count: 0, rows: 0 };
      const onWarn = (code, detail) => {
        if (code === 'invalid-amount') invalidAmount += 1;
        warnImport(code, detail);
      };
      // Transactions to write, collected across all sheets: { id, data }.
      const pending = [];
      const merchantCategoryMap = await loadMerchantCategoryMap(user.uid);

      try {
        for (const sheetName of workbook.SheetNames) {
          const worksheet = workbook.Sheets[sheetName];
          const json = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

          if (json.length < 2) {
            emptySheets += 1;
            continue;
          }

          let parsed = [];
          if (cardType === SOURCE.ISRACARD) {
            parsed = parseIsracardSheet(json, { merchantCategoryMap, onWarn });
          } else if (cardType === SOURCE.MAX) {
            parsed = parseMaxSheet(json, { merchantCategoryMap, onWarn });
          }

          for (const { rowIndex, transaction } of parsed) {
            const docData = { ...transaction, uid: user.uid };
            pending.push({
              id: buildTransactionId({
                uid: user.uid,
                source: docData.source,
                date: docData.date,
                merchant: docData.merchant,
                amount: docData.amount,
                rowKey: `${sheetName}#${rowIndex}`,
              }),
              data: docData,
            });
          }
        }
      } catch (err) {
        failRead(err);
        return;
      }

      // Deterministic ids: re-importing the same file overwrites the same documents.
      // Every document carries uid === the signed-in user, as firestore.rules requires.
      total = await commitTransactions(pending, ({ rows }) => {
        failedChunks.count += 1;
        failedChunks.rows += rows;
      });

      devLog(`✔️ הסתיים ייבוא: נוספו ${total} פעולות`);
      setSelectedFile(null);
      setCardType('');
      // The dialog stays open to show what happened.
      setImportResult(buildImportReport({
        imported: total,
        attempted: pending.length,
        failedRows: failedChunks.rows,
        failedChunks: failedChunks.count,
        invalidAmount,
        emptySheets,
      }));
    };

    reader.onerror = () => {
      console.error('Failed to read the import file', reader.error);
      setSelectedFile(null);
      setImportError(IMPORT_FILE_ERRORS.unreadable);
    };

    reader.readAsBinaryString(selectedFile);
  };

  return (
    <>
      {importResult ? (
        <div className="mt-4 flex flex-col gap-4">
          <div role={importResult.tone === 'success' || importResult.tone === 'info' ? 'status' : 'alert'}
            className={importResult.tone === 'success' || importResult.tone === 'info' ? 'text-foreground' : 'text-danger'}>
            {importResult.lines.map((line) => <p key={line} className="mb-1">{line}</p>)}
          </div>
          <Button onClick={onDone}>סגור</Button>
        </div>
      ) : !cardType ? (
        <div className="mt-4 flex flex-col gap-3">
          <Button variant="outline" size="lg" onClick={() => setCardType(SOURCE.MAX)} className="justify-start">
            <CreditCard size={20} aria-hidden="true" />Max
          </Button>
          <Button variant="outline" size="lg" onClick={() => setCardType(SOURCE.ISRACARD)} className="justify-start">
            <CreditCard size={20} aria-hidden="true" />ישראכרט
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <p id="import-file-label" className="font-medium text-foreground">בחר קובץ מסוג XLSX</p>
          <input
            type="file"
            accept=".xlsx"
            aria-labelledby="import-file-label"
            onChange={handleFileSelection}
            className="block w-full rounded-control border border-input bg-background p-2 text-sm file:me-3 file:rounded-control file:border-0 file:bg-primary-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary"
          />
          {importError && <p role="alert" className="text-sm text-danger">{importError}</p>}
          <Button onClick={handleProcessImport}><Upload size={18} aria-hidden="true" />ייבוא</Button>
          <Button variant="outline" onClick={() => { setCardType(''); setSelectedFile(null); setImportError(''); }}>
            <ArrowRight size={18} aria-hidden="true" />חזור
          </Button>
        </div>
      )}
    </>
  );
}
