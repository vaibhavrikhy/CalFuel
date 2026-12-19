import { asksAboutDrinking } from '../lib/features'

interface Props {
  age: number
  drinksAlcohol: boolean | null
  tracksSkin: boolean | null
  onChange: (k: 'drinksAlcohol' | 'tracksSkin', v: boolean) => void
}

function YesNo({ id, label, help, value, onPick }: { id: string; label: string; help: string; value: boolean | null; onPick: (v: boolean) => void }) {
  return (
    <div className="full yesno">
      <div className="yesno-q" id={id}>{label}</div>
      <small>{help}</small>
      <div className="seg" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }} role="group" aria-labelledby={id}>
        <button type="button" aria-pressed={value === true} onClick={() => onPick(true)}>Yes</button>
        <button type="button" aria-pressed={value === false} onClick={() => onPick(false)}>No</button>
      </div>
    </div>
  )
}

export function AboutYouQuestions({ age, drinksAlcohol, tracksSkin, onChange }: Props) {
  return (
    <>
      {asksAboutDrinking(age) && (
        <YesNo id="qDrinks" label="You're 21 or older. Do you drink alcohol?" help="Yes adds drink logging and an alcohol summary."
          value={drinksAlcohol} onPick={(v) => onChange('drinksAlcohol', v)} />
      )}
      <YesNo id="qSkin" label="Do you have a skin condition or allergy you want to track?" help="For example eczema, hives or rashes. Yes adds skin notes and flare patterns."
        value={tracksSkin} onPick={(v) => onChange('tracksSkin', v)} />
    </>
  )
}
