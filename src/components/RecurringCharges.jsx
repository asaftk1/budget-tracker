import { Repeat } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import Bidi from './Bidi';
import Money from './Money';
import { StateMessage } from './PageState';
import { SOURCE_LABELS } from '../constants';

// What is charged every month: subscriptions that could be cancelled, apart from fixed costs that could
// not. charges is what findRecurringCharges returns; every line shows the numbers it is based on.
export default function RecurringCharges({ charges }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Repeat size={20} className="text-muted-foreground" aria-hidden="true" />
          חיובים שחוזרים כל חודש
        </CardTitle>
      </CardHeader>
      <CardContent>
        {charges.length === 0 ? (
          <StateMessage icon={Repeat} compact>
            <p className="text-muted-foreground">עוד לא נמצאו. חיוב קבוע מזוהה אחרי שלושה חודשים רצופים.</p>
          </StateMessage>
        ) : (
          <div className="grid gap-section lg:grid-cols-2">
            <Group title="מנויים שאפשר לבטל" charges={charges.filter((charge) => !charge.isFixedCost)} />
            <Group title="הוצאות קבועות" charges={charges.filter((charge) => charge.isFixedCost)} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Group({ title, charges }) {
  if (charges.length === 0) return null;
  const total = charges.reduce((sum, { agorot }) => sum + agorot, 0);
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 border-b pb-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-sm text-muted-foreground"><Money agorot={total} fractionDigits={0} /> בחודש</span>
      </div>
      <ul className="divide-y">
        {charges.map(({ name, source, agorot, previousAgorot, yearlyAgorot, months }) => (
          <li key={`${source}|${name}`} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              {/* A flex item keeps its own direction and still starts at the right edge. */}
              <div className="flex"><Bidi className="truncate font-medium">{name}</Bidi></div>
              <p className="text-xs text-muted-foreground">
                <Money agorot={yearlyAgorot} fractionDigits={0} /> בשנה · {months} חודשים ברצף
                {source && ` · ${SOURCE_LABELS[source]}`}
                {previousAgorot !== null && <> · המחיר היה <Money agorot={previousAgorot} /></>}
              </p>
            </div>
            <Money agorot={agorot} className="shrink-0 font-semibold text-expense" />
          </li>
        ))}
      </ul>
    </section>
  );
}
