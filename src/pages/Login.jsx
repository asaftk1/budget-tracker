import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Wallet } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import usePageTitle from "../hooks/usePageTitle";
import { authErrorMessage } from "../lib/authErrors";

// What the form is used for. failed is said when the server refuses without a reason we know.
const MODES = {
  login: { title: "התחברות", working: "מתחבר…", failed: "ההתחברות נכשלה. כדאי לנסות שוב." },
  signup: { title: "הרשמה", working: "נרשם…", failed: "ההרשמה נכשלה. כדאי לנסות שוב." },
  reset: { title: "איפוס סיסמה", action: "שליחת קישור לאיפוס", working: "שולח…", failed: "שליחת הקישור נכשלה. כדאי לנסות שוב." },
};
const MIN_PASSWORD = 6; // what Firebase Auth asks for

const TEXT_BUTTON = "inline-flex min-h-touch items-center rounded text-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0 sm:py-1";

export default function Login() {
  const { user, signInWithGoogle, signInWithEmail, signUpWithEmail, sendPasswordReset, resendVerification } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef(null);

  const [mode, setMode] = useState("login"); // a key of MODES
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({}); // by field name, and "form" for what the server refused
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const { title, action = title, working, failed } = MODES[mode];
  usePageTitle(title);

  useEffect(() => {
    if (user && user.emailVerified) navigate("/dashboard");
  }, [user, navigate]);

  const clearMessages = () => {
    setErrors({});
    setInfo("");
    setNeedsVerification(false);
  };

  const changeMode = (next) => {
    clearMessages();
    setMode(next);
    formRef.current.elements.email.focus(); // the button that was pressed may be gone
  };

  // Runs a request to the server and shows what it refused.
  const request = async (run) => {
    clearMessages();
    try {
      await run();
    } catch (err) {
      setNeedsVerification(err?.code === "auth/email-not-verified");
      // A closed Google window has no message.
      setErrors({ form: authErrorMessage(err, failed) });
    }
  };

  const validate = () => {
    const problems = {};
    if (!email) problems.email = "יש להזין אימייל";
    else if (formRef.current.elements.email.validity.typeMismatch) problems.email = "הכתובת לא תקינה. היא צריכה להיראות כמו name@example.com";
    if (mode !== "reset" && !password) problems.password = "יש להזין סיסמה";
    else if (mode === "signup" && password.length < MIN_PASSWORD) problems.password = `הסיסמה צריכה להיות באורך ${MIN_PASSWORD} תווים לפחות`;
    return problems;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const problems = validate();
    const [first] = Object.keys(problems);
    if (first) {
      clearMessages();
      setErrors(problems);
      formRef.current.elements[first].focus();
      return;
    }

    setBusy(true);
    await request(async () => {
      if (mode === "signup") {
        await signUpWithEmail(email, password);
        setMode("login");
        setPassword("");
        setInfo("נשלח אליך מייל לאימות הכתובת. אחרי האישור אפשר להתחבר. אם הוא לא הגיע, כדאי לבדוק בספאם.");
      } else if (mode === "reset") {
        await sendPasswordReset(email);
        setInfo("אם יש חשבון עם הכתובת הזאת, נשלח אליה קישור לבחירת סיסמה חדשה. אם הוא לא הגיע, כדאי לבדוק בספאם.");
      } else {
        await signInWithEmail(email, password);
        // Navigate explicitly: the user object is mutated by reload(), which does not trigger a re-render.
        navigate("/dashboard");
      }
    });
    setBusy(false);
  };

  const handleResend = async () => {
    try {
      setErrors({});
      await resendVerification();
      setNeedsVerification(false);
      setInfo("מייל האימות נשלח שוב. כדאי לבדוק גם בספאם.");
    } catch (err) {
      setErrors({ form: "שליחת מייל האימות נכשלה. כדאי לנסות שוב בעוד כמה דקות." });
    }
  };

  // Props shared by the two fields.
  const bind = (name, value, setValue) => ({
    id: `login-${name}`,
    name,
    value,
    onChange: (event) => {
      setValue(event.target.value);
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    },
    invalid: Boolean(errors[name]),
    "aria-describedby": errors[name] ? `login-${name}-error` : undefined,
    dir: "ltr",
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="w-full max-w-sm rounded-card border bg-card p-6 sm:p-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-card bg-primary text-primary-foreground" aria-hidden="true">
            <Wallet size={24} />
          </span>
          <p className="text-sm font-medium text-muted-foreground">מעקב תקציב</p>
          <h1 className="text-title">{title}</h1>
          {mode === "reset" && <p className="text-sm text-muted-foreground">נשלח קישור לבחירת סיסמה חדשה לכתובת שאיתה נרשמת.</p>}
        </div>

        {/* A real form, so Enter submits. noValidate keeps the browser from adding its own popups. */}
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <Label htmlFor="login-email">אימייל</Label>
            <Input {...bind("email", email, setEmail)} type="email" autoComplete="email" />
            <FieldError name="email" errors={errors} />
          </div>
          {mode !== "reset" && (
            <div>
              <Label htmlFor="login-password">סיסמה</Label>
              <Input {...bind("password", password, setPassword)} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} />
              <FieldError name="password" errors={errors} />
              {mode === "login" && <button type="button" className={TEXT_BUTTON} onClick={() => changeMode("reset")}>שכחתי סיסמה</button>}
            </div>
          )}

          <div role="status">{info && <p className="rounded-control bg-primary-soft px-3 py-2 text-sm">{info}</p>}</div>
          {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
          {needsVerification && <button type="button" className={TEXT_BUTTON} onClick={handleResend}>שליחת מייל האימות שוב</button>}

          <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? working : action}</Button>

          <p className="text-center text-sm text-muted-foreground">
            {mode === "login" ? "אין לך חשבון? " : mode === "signup" && "כבר יש לך חשבון? "}
            <button type="button" className={TEXT_BUTTON} onClick={() => changeMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "להרשמה" : mode === "signup" ? "להתחברות" : "חזרה להתחברות"}
            </button>
          </p>
        </form>

        {mode !== "reset" && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground" role="separator">
              <span className="h-px flex-1 bg-border" />
              <span>או</span>
              <span className="h-px flex-1 bg-border" />
            </div>
            {/* This does not lock the form: Firebase notices a closed window only many seconds later. */}
            <Button type="button" variant="outline" size="lg" onClick={() => request(signInWithGoogle)} className="w-full">
              התחברות עם Google
            </Button>
          </>
        )}
      </div>
    </main>
  );
}

const FieldError = ({ name, errors }) => (errors[name]
  ? <p id={`login-${name}-error`} role="alert" className="mt-1.5 text-sm text-danger">{errors[name]}</p>
  : null);
