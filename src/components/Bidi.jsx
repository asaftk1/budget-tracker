const HEBREW = /[֐-׿]/;

// A name typed by the user or printed on a statement, inside Hebrew text. Isolated like a plain <bdi>,
// but a name that mixes both languages ("IKEA ראשון לציון") reads from the right, as on the statement;
// <bdi> alone would go by its first letter.
export default function Bidi({ children, ...props }) {
  return <bdi dir={HEBREW.test(children) ? 'rtl' : 'ltr'} {...props}>{children}</bdi>;
}
