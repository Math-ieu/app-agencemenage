import { useState, useEffect } from "react";
import { FormulaBox, B, s, OptRow, ResultBar, fmt, Field } from "./QuoteShared";
import type { QuotePrestationLine } from "./QuoteSection";
import JoursInterventionSelector, { getInitialDays, formatDaysSummary, getDefaultDaysForCount, addHoursToTime } from "./JoursInterventionSelector";

const visitsMap: Record<string, number> = {
  "1foisParSemaine": 1,
  "2foisParSemaine": 2,
  "3foisParSemaine": 3,
  "4foisParSemaine": 4,
  "5foisParSemaine": 5,
  "6foisParSemaine": 6,
  "7foisParSemaine": 7,
  "3foisParMois": 0.75,
  "2foisParMois": 0.5,
  "1foisParMois": 0.25,
  "4foisParMois": 1,
};

const PLACEMENT_FREQUENCES = [
  { value: "1foisParSemaine", label: "1 fois par semaine" },
  { value: "2foisParSemaine", label: "2 fois par semaine" },
  { value: "3foisParSemaine", label: "3 fois par semaine" },
  { value: "4foisParSemaine", label: "4 fois par semaine" },
  { value: "5foisParSemaine", label: "5 fois par semaine" },
  { value: "6foisParSemaine", label: "6 fois par semaine" },
  { value: "7foisParSemaine", label: "7 fois par semaine" },
  { value: "1foisParMois", label: "1 fois par mois" },
  { value: "2foisParMois", label: "2 fois par mois" },
  { value: "3foisParMois", label: "3 fois par mois" },
  { value: "4foisParMois", label: "4 fois par mois" },
];

const uiSubFreqMap: Record<string, string> = {
  "1/sem": "1foisParSemaine",
  "2/sem": "2foisParSemaine",
  "3/sem": "3foisParSemaine",
  "4/sem": "4foisParSemaine",
  "5/sem": "5foisParSemaine",
  "6/sem": "6foisParSemaine",
  "7/sem": "7foisParSemaine",
  "1/mois": "1foisParMois",
  "2/mois": "2foisParMois",
  "3/mois": "3foisParMois",
  "4/mois": "4foisParMois",
};

interface PlacementQuoteProps {
  demande: any;
  onPrestationsChange?: (prestations: QuotePrestationLine[], total: number, extra?: Record<string, any>) => void;
}

export default function PlacementQuote({ demande, onPrestationsChange }: PlacementQuoteProps) {
  const svcNorm = (demande.service || '').toLowerCase();
  const initialMode =
    demande.formulaire_data?.service_type === 'premium' ||
    demande.formulaire_data?.service_type === 'gestion360' ||
    svcNorm.includes('360') ||
    svcNorm.includes('clé en main') ||
    svcNorm.includes('cle en main')
      ? 'g360'
      : 'flex';
  const [mode, setMode] = useState(initialMode);
  return (
    <div className="quote-calculator">
      <div style={s.subTabs}>
        {[["flex", "Personnel de ménage dédié"], ["g360", "Nettoyage clé en main"]].map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)}
            style={{ ...s.subTab, ...(mode === k ? s.subTabOn : {}) }}>{l}</button>
        ))}
      </div>
      {mode === "flex" ? <FlexCalc demande={demande} onPrestationsChange={onPrestationsChange} /> : <G360Calc demande={demande} onPrestationsChange={onPrestationsChange} />}
    </div>
  );
}

function FlexCalc({ demande, onPrestationsChange }: PlacementQuoteProps) {
  const data = demande.formulaire_data || {};
  const [hj, setHj] = useState(data.heures_par_jour || 4);
  const [js, setJs] = useState(data.jours_par_semaine ? (data.jours_par_semaine === 7 ? "30" : data.jours_par_semaine === 6 ? "26" : "22") : "22");
  const [nb, setNb] = useState(() => data.nb_intervenantes || data.nb_intervenants || data.numberOfPeople || data.nb_personnel || demande.nb_intervenants || 1);
  const [eng, setEng] = useState(data.engagement_mois === 12 ? "0.10" : data.engagement_mois === 6 ? "0.05" : "0");
  const [ferie, setFerie] = useState(Boolean(data.ferie || data.majoration_ferie));
  const [tenue, setTenue] = useState(data.tenue_travail !== undefined ? Boolean(data.tenue_travail) : true);
  const [frequency, setFrequency] = useState(data.frequency || "oneshot");
  const [subFrequency, setSubFrequency] = useState(() => {
    if (data.subFrequency) return data.subFrequency;
    const freqVal = data.frequence || demande.frequency_label || "";
    return uiSubFreqMap[freqVal] || "1foisParSemaine";
  });

  // Sync state with props
  useEffect(() => {
    const freshData = demande.formulaire_data || {};
    const freshNb = freshData.nb_intervenantes || freshData.nb_intervenants || freshData.numberOfPeople || freshData.nb_personnel || demande.nb_intervenants;
    if (freshNb !== undefined && freshNb !== null && freshNb !== "" && !isNaN(Number(freshNb))) {
      setNb(Number(freshNb));
    }
  }, [
    demande.id,
    demande.nb_intervenants,
    demande.formulaire_data?.nb_intervenantes,
    demande.formulaire_data?.nb_intervenants,
    demande.formulaire_data?.numberOfPeople,
    demande.formulaire_data?.nb_personnel
  ]);

  const isAbo = frequency === "subscription";
  const targetCount = isAbo
    ? (subFrequency.includes("1fois") ? 1
      : subFrequency.includes("2fois") ? 2
      : subFrequency.includes("3fois") ? 3
      : subFrequency.includes("4fois") ? 4
      : subFrequency.includes("5fois") ? 5
      : subFrequency.includes("6fois") ? 6
      : subFrequency.includes("7fois") ? 7
      : 1)
    : (js === "30" ? 7 : js === "26" ? 6 : 5);

  const [selectedDays, setSelectedDays] = useState(() =>
    getInitialDays(data, demande, true, targetCount)
  );

  const handleDaysChange = (newDays: string[]) => {
    setSelectedDays(newDays);
    if (isAbo && newDays.length > 0) {
      const matchedCadence = `${newDays.length}foisParSemaine`;
      if (['1foisParSemaine', '2foisParSemaine', '3foisParSemaine', '4foisParSemaine', '5foisParSemaine', '6foisParSemaine', '7foisParSemaine'].includes(matchedCadence)) {
        setSubFrequency(matchedCadence);
      }
    } else if (!isAbo && newDays.length > 0) {
      if (newDays.length >= 7) setJs("30");
      else if (newDays.length === 6) setJs("26");
      else setJs("22");
    }
  };

  const handleSubFrequencyChange = (newSub: string) => {
    setSubFrequency(newSub);
    const newCount = newSub.includes("1fois") ? 1
      : newSub.includes("2fois") ? 2
      : newSub.includes("3fois") ? 3
      : newSub.includes("4fois") ? 4
      : newSub.includes("5fois") ? 5
      : newSub.includes("6fois") ? 6
      : newSub.includes("7fois") ? 7
      : 1;
    setSelectedDays(prev => {
      if (prev.length === newCount) return prev;
      return getDefaultDaysForCount(newCount);
    });
  };

  const handleJsChange = (newJs: string) => {
    setJs(newJs);
    const newCount = newJs === "30" ? 7 : newJs === "26" ? 6 : 5;
    setSelectedDays(getDefaultDaysForCount(newCount));
  };

  const jm = frequency === "subscription" ? (visitsMap[subFrequency] * 4) : parseFloat(js);
  const hm = hj * jm;
  const base = hm * 32 * nb * (ferie ? 1.20 : 1);
  const reduction = parseFloat(eng);
  const frequencyDiscount = frequency === "subscription" ? 0.10 : 0.00;
  const frequencyDiscountMontant = Math.round(base * frequencyDiscount);
  const reductionMontant = Math.round(base * reduction);
  const tenueCost = tenue ? 200 * nb : 0;
  const total = Math.round(base * (1 - reduction - frequencyDiscount)) + tenueCost;
  const engLabel = eng === "0.05" ? "6 mois" : eng === "0.10" ? "12 mois" : "";
  const engPct = Math.round(reduction * 100);
  const jsSem = frequency === "subscription" ? (visitsMap[subFrequency] || 1) : (jm === 22 ? 5 : jm === 26 ? 6 : 7);

  useEffect(() => {
    if (!onPrestationsChange) return;
    
    const subFreqObj = PLACEMENT_FREQUENCES.find(f => f.value === subFrequency);
    const subFreqLabel = subFreqObj ? subFreqObj.label.toLowerCase() : "";
    const daysFormatted = formatDaysSummary(selectedDays);
    const scheduleLabel = frequency === "subscription"
      ? `${hj}h/j, ${subFreqLabel}${daysFormatted ? ` (${daysFormatted})` : ""} (${hm}h/mois)`
      : `${hj}h/j × ${jsSem}j/sem${daysFormatted ? ` (${daysFormatted})` : ""} (${hm}h/mois)`;

    const prestations: QuotePrestationLine[] = [
      { designation: `Mise à disposition — ${nb} intervenante — ${scheduleLabel}`, montant: Math.round(base) },
    ];
    if (frequencyDiscountMontant > 0) {
      prestations.push({ designation: `Remise abonnement (–10%)`, montant: -frequencyDiscountMontant, isReduction: true });
    }
    if (reductionMontant > 0) {
      prestations.push({ designation: `Réduction engagement ${engLabel} (–${engPct}%)`, montant: -reductionMontant, isReduction: true });
    }
    if (tenueCost > 0) {
      prestations.push({ designation: `Tenue de travail fournie (${nb} personne${nb > 1 ? "s" : ""})`, montant: tenueCost });
    }
    if (ferie) {
      prestations.push({ designation: "Majoration jours fériés (+20%)", montant: "Inclus" });
    }
    onPrestationsChange(prestations, total, {
      heures_par_jour: hj, jours_par_semaine: jsSem, heures_par_mois: hm,
      nb_intervenantes: nb, nb_intervenants: nb, nb_personnel: nb, numberOfPeople: nb, prix_base: Math.round(base),
      reduction: reductionMontant + frequencyDiscountMontant,
      reduction_montant: reductionMontant + frequencyDiscountMontant,
      reduction_pourcentage: engPct + (frequency === "subscription" ? 10 : 0),
      engagement_mois: eng === "0.05" ? 6 : eng === "0.10" ? 12 : 0,
      tenue_travail: tenueCost,
      service_type: "flexible",
      frequency,
      subFrequency,
      jours_intervention: selectedDays,
      jours_passage: daysFormatted,
      jours_intervention_detail: selectedDays.map(j => ({
        jour: j,
        heure_debut: data.heure || demande.heure_intervention || '09:00',
        heure_fin: addHoursToTime(data.heure || demande.heure_intervention || '09:00', Math.min(8, Math.round(hj)) || 4)
      })),
      ferie: ferie,
      majoration_ferie: ferie,
    });
  }, [hj, js, nb, eng, ferie, tenue, base, total, reductionMontant, frequencyDiscountMontant, frequency, subFrequency, tenueCost, hm, jsSem, engLabel, engPct, selectedDays]);

  return (
    <div>
      <FormulaBox>
        <B>Modèle A — Facturation horaire :</B> Heures/mois × 32 DH/h × Nb personnes
        <br />Le client pilote les opérations. L'agence gère tout le back-office RH (contrats, paie, remplacements).
      </FormulaBox>
      <div style={s.grid2}>
        <div>
          <Field label="Heures/jour">
            <input type="number" value={hj} onChange={e => setHj(+e.target.value)} style={s.input as any} />
          </Field>
          <Field label="Jours/mois">
            <select value={js} onChange={e => handleJsChange(e.target.value)} disabled={frequency === "subscription"} style={{ ...s.input, opacity: frequency === "subscription" ? 0.5 : 1 } as any}>
              <option value="22">22j (5j/sem)</option>
              <option value="26">26j (6j/sem)</option>
              <option value="30">30j (7j/sem)</option>
            </select>
          </Field>
          <Field label="Effectif">
            <input type="number" value={nb} onChange={e => setNb(+e.target.value)} style={s.input as any} />
          </Field>
        </div>
        <div>
          <Field label="Engagement">
            <select value={eng} onChange={e => setEng(e.target.value)} style={s.input as any}>
              <option value="0">Mensuel</option>
              <option value="0.05">6 mois (−5%)</option>
              <option value="0.10">12 mois (−10%)</option>
            </select>
          </Field>
          <Field label="Fréquence">
            <select value={frequency} onChange={e => setFrequency(e.target.value)} style={s.input as any}>
              <option value="oneshot">Une fois</option>
              <option value="subscription">Abonnement (-10%)</option>
            </select>
          </Field>
          {frequency === "subscription" && (
            <Field label="Cadence d'abonnement">
              <select value={subFrequency} onChange={e => handleSubFrequencyChange(e.target.value)} style={s.input as any}>
                <option value="1foisParSemaine">1 fois par semaine</option>
                <option value="2foisParSemaine">2 fois par semaine</option>
                <option value="3foisParSemaine">3 fois par semaine</option>
                <option value="4foisParSemaine">4 fois par semaine</option>
                <option value="5foisParSemaine">5 fois par semaine</option>
                <option value="6foisParSemaine">6 fois par semaine</option>
                <option value="7foisParSemaine">7 fois par semaine</option>
                <option value="1foisParMois">1 fois par mois</option>
                <option value="2foisParMois">2 fois par mois</option>
                <option value="3foisParMois">3 fois par mois</option>
                <option value="4foisParMois">4 fois par mois</option>
              </select>
            </Field>
          )}
          <OptRow label="Jours fériés" price="+20%" checked={ferie} onChange={setFerie} />
          <OptRow label="Tenue de travail fournie" note="+200 DH/pers — coût unique facturé au 1er mois" price="+200 DH/pers" checked={tenue} onChange={setTenue} />
        </div>
      </div>
      <JoursInterventionSelector
        selectedDays={selectedDays}
        onChange={handleDaysChange}
        isAbo={true}
      />
      <ResultBar
        detail={`${hm.toFixed(0)}h × 32 DH × ${nb} pers${ferie ? " × 1,20" : ""}${frequencyDiscount > 0 ? " × 0,90" : ""}${reduction > 0 ? ` × ${(1 - reduction).toFixed(2)}` : ""}`}
        total={`${fmt(total)} DH`} label="Mensuel HT" />
    </div>
  );
}

function G360Calc({ demande, onPrestationsChange }: PlacementQuoteProps) {
  const data = demande.formulaire_data || {};
  const [hj, setHj] = useState(data.heures_par_jour || 4);
  const [js, setJs] = useState(data.jours_par_semaine ? (data.jours_par_semaine === 7 ? "30" : data.jours_par_semaine === 6 ? "26" : "22") : "22");
  const [nb, setNb] = useState(() => Math.max(2, data.nb_intervenantes || data.nb_intervenants || data.numberOfPeople || data.nb_personnel || demande.nb_intervenants || 2));
  const [eng, setEng] = useState(data.engagement_mois === 12 ? "0.10" : data.engagement_mois === 6 ? "0.05" : "0");
  const [ferie, setFerie] = useState(Boolean(data.ferie || data.majoration_ferie));
  const [frequency, setFrequency] = useState(data.frequency || "oneshot");
  const [subFrequency, setSubFrequency] = useState(() => {
    if (data.subFrequency) return data.subFrequency;
    const freqVal = data.frequence || demande.frequency_label || "";
    return uiSubFreqMap[freqVal] || "1foisParSemaine";
  });

  // Sync state with props
  useEffect(() => {
    const freshData = demande.formulaire_data || {};
    const freshNb = freshData.nb_intervenantes || freshData.nb_intervenants || freshData.numberOfPeople || freshData.nb_personnel || demande.nb_intervenants;
    if (freshNb !== undefined && freshNb !== null && freshNb !== "" && !isNaN(Number(freshNb))) {
      setNb(Math.max(2, Number(freshNb)));
    }
  }, [
    demande.id,
    demande.nb_intervenants,
    demande.formulaire_data?.nb_intervenantes,
    demande.formulaire_data?.nb_intervenants,
    demande.formulaire_data?.numberOfPeople,
    demande.formulaire_data?.nb_personnel
  ]);

  const isAbo = frequency === "subscription";
  const targetCount = isAbo
    ? (subFrequency.includes("1fois") ? 1
      : subFrequency.includes("2fois") ? 2
      : subFrequency.includes("3fois") ? 3
      : subFrequency.includes("4fois") ? 4
      : subFrequency.includes("5fois") ? 5
      : subFrequency.includes("6fois") ? 6
      : subFrequency.includes("7fois") ? 7
      : 1)
    : (js === "30" ? 7 : js === "26" ? 6 : 5);

  const [selectedDays, setSelectedDays] = useState(() =>
    getInitialDays(data, demande, true, targetCount)
  );

  const handleDaysChange = (newDays: string[]) => {
    setSelectedDays(newDays);
    if (isAbo && newDays.length > 0) {
      const matchedCadence = `${newDays.length}foisParSemaine`;
      if (['1foisParSemaine', '2foisParSemaine', '3foisParSemaine', '4foisParSemaine', '5foisParSemaine', '6foisParSemaine', '7foisParSemaine'].includes(matchedCadence)) {
        setSubFrequency(matchedCadence);
      }
    } else if (!isAbo && newDays.length > 0) {
      if (newDays.length >= 7) setJs("30");
      else if (newDays.length === 6) setJs("26");
      else setJs("22");
    }
  };

  const handleSubFrequencyChange = (newSub: string) => {
    setSubFrequency(newSub);
    const newCount = newSub.includes("1fois") ? 1
      : newSub.includes("2fois") ? 2
      : newSub.includes("3fois") ? 3
      : newSub.includes("4fois") ? 4
      : newSub.includes("5fois") ? 5
      : newSub.includes("6fois") ? 6
      : newSub.includes("7fois") ? 7
      : 1;
    setSelectedDays(prev => {
      if (prev.length === newCount) return prev;
      return getDefaultDaysForCount(newCount);
    });
  };

  const handleJsChange = (newJs: string) => {
    setJs(newJs);
    const newCount = newJs === "30" ? 7 : newJs === "26" ? 6 : 5;
    setSelectedDays(getDefaultDaysForCount(newCount));
  };

  const nbS = Math.max(nb, 2);
  const jm = frequency === "subscription" ? (visitsMap[subFrequency] * 4) : parseFloat(js);
  const hm = hj * jm;
  const base = hm * 45 * nbS * (ferie ? 1.20 : 1);
  const reduction = parseFloat(eng);
  const frequencyDiscount = frequency === "subscription" ? 0.10 : 0.00;
  const frequencyDiscountMontant = Math.round(base * frequencyDiscount);
  const reductionMontant = Math.round(base * reduction);
  const superv = nbS < 3 ? 800 : 0;
  const total = Math.round(base * (1 - reduction - frequencyDiscount)) + superv;
  const engLabel = eng === "0.05" ? "6 mois" : eng === "0.10" ? "12 mois" : "";
  const engPct = Math.round(reduction * 100);
  const jsSem = frequency === "subscription" ? (visitsMap[subFrequency] || 1) : (jm === 22 ? 5 : jm === 26 ? 6 : 7);

  useEffect(() => {
    if (!onPrestationsChange) return;

    const subFreqObj = PLACEMENT_FREQUENCES.find(f => f.value === subFrequency);
    const subFreqLabel = subFreqObj ? subFreqObj.label.toLowerCase() : "";
    const daysFormatted = formatDaysSummary(selectedDays);
    const scheduleLabel = frequency === "subscription"
      ? `${hj}h/j, ${subFreqLabel}${daysFormatted ? ` (${daysFormatted})` : ""} (${hm}h/mois)`
      : `${hj}h/j × ${jsSem}j/sem${daysFormatted ? ` (${daysFormatted})` : ""} (${hm}h/mois)`;

    const prestations: QuotePrestationLine[] = [
      { designation: `Nettoyage clé en main — ${nbS} intervenante(s) — ${scheduleLabel}`, montant: Math.round(base) },
    ];
    if (frequencyDiscountMontant > 0) {
      prestations.push({ designation: `Remise abonnement (–10%)`, montant: -frequencyDiscountMontant, isReduction: true });
    }
    if (reductionMontant > 0) {
      prestations.push({ designation: `Réduction engagement ${engLabel} (–${engPct}%)`, montant: -reductionMontant, isReduction: true });
    }
    prestations.push({ designation: `Tenues de travail incluses (${nbS} personne${nbS > 1 ? "s" : ""})`, montant: "Inclus" });
    prestations.push({ designation: "Supervision qualité incluse (≥3 personnes)", montant: "Inclus" });
    if (superv > 0) {
      prestations.push({ designation: "Supplément supervision (< 3 personnes)", montant: superv });
    }
    if (ferie) {
      prestations.push({ designation: "Majoration jours fériés (+20%)", montant: "Inclus" });
    }
    onPrestationsChange(prestations, total, {
      heures_par_jour: hj, jours_par_semaine: jsSem, heures_par_mois: hm,
      nb_intervenantes: nbS, nb_intervenants: nbS, nb_personnel: nbS, numberOfPeople: nbS, prix_base: Math.round(base),
      reduction: reductionMontant + frequencyDiscountMontant,
      reduction_montant: reductionMontant + frequencyDiscountMontant,
      reduction_pourcentage: engPct + (frequency === "subscription" ? 10 : 0),
      engagement_mois: eng === "0.05" ? 6 : eng === "0.10" ? 12 : 3,
      service_type: "gestion360",
      frequency,
      subFrequency,
      jours_intervention: selectedDays,
      jours_passage: daysFormatted,
      jours_intervention_detail: selectedDays.map(j => ({
        jour: j,
        heure_debut: data.heure || demande.heure_intervention || '09:00',
        heure_fin: addHoursToTime(data.heure || demande.heure_intervention || '09:00', Math.min(8, Math.round(hj)) || 4)
      })),
      ferie: ferie,
      majoration_ferie: ferie,
    });
  }, [hj, js, nb, eng, ferie, base, total, reductionMontant, frequencyDiscountMontant, frequency, subFrequency, superv, hm, jsSem, nbS, engLabel, engPct, selectedDays]);

  return (
    <div>
      <FormulaBox>
        <B>Nettoyage clé en main :</B> L'agence pilote de A à Z — équipes, méthodes, produits, supervision, reporting. <B>Taux :</B> 45 DH/h/personne
        <br /><span style={{ fontSize: 10, display: "block", marginTop: 3 }}>Inclus : tenues, check-lists qualité, remplacement le jour même, SLA réclamations 24h, reporting mensuel. Supervision gratuite dès 3 personnes.</span>
      </FormulaBox>
      <div style={s.grid2}>
        <div>
          <Field label="Heures/jour">
            <input type="number" value={hj} onChange={e => setHj(+e.target.value)} style={s.input as any} />
          </Field>
          <Field label="Jours/mois">
            <select value={js} onChange={e => handleJsChange(e.target.value)} disabled={frequency === "subscription"} style={{ ...s.input, opacity: frequency === "subscription" ? 0.5 : 1 } as any}>
              <option value="22">22j (5j/sem)</option>
              <option value="26">26j (6j/sem)</option>
              <option value="30">30j (7j/sem)</option>
            </select>
          </Field>
          <Field label="Effectif (min 2)">
            <input type="number" value={nb} onChange={e => setNb(Math.max(2, +e.target.value))} style={s.input as any} />
          </Field>
        </div>
        <div>
          <Field label="Engagement">
            <select value={eng} onChange={e => setEng(e.target.value)} style={s.input as any}>
              <option value="0">3 mois</option>
              <option value="0.05">6 mois (−5%)</option>
              <option value="0.10">12 mois (−10%)</option>
            </select>
          </Field>
          <Field label="Fréquence">
            <select value={frequency} onChange={e => setFrequency(e.target.value)} style={s.input as any}>
              <option value="oneshot">Une fois</option>
              <option value="subscription">Abonnement (-10%)</option>
            </select>
          </Field>
          {frequency === "subscription" && (
            <Field label="Cadence d'abonnement">
              <select value={subFrequency} onChange={e => handleSubFrequencyChange(e.target.value)} style={s.input as any}>
                <option value="1foisParSemaine">1 fois par semaine</option>
                <option value="2foisParSemaine">2 fois par semaine</option>
                <option value="3foisParSemaine">3 fois par semaine</option>
                <option value="4foisParSemaine">4 fois par semaine</option>
                <option value="5foisParSemaine">5 fois par semaine</option>
                <option value="6foisParSemaine">6 fois par semaine</option>
                <option value="7foisParSemaine">7 fois par semaine</option>
                <option value="1foisParMois">1 fois par mois</option>
                <option value="2foisParMois">2 fois par mois</option>
                <option value="3foisParMois">3 fois par mois</option>
                <option value="4foisParMois">4 fois par mois</option>
              </select>
            </Field>
          )}
          <OptRow label="Jours fériés" price="+20%" checked={ferie} onChange={setFerie} />
          <div style={{ marginTop: 8, padding: "8px", background: "#F0FDF4", borderRadius: 8, fontSize: 10, color: "#166534" }}>
            ✓ Tenues fournies incluses ·<br></br>✓ Supervision incluse (≥3 personnes)
·{nbS < 3 && <div style={{ color: "#92400E" }}>⚠ 2 personnes : supervision +800 DH/mois</div>}✓ Engagement minimum 3 mois
            
          </div>
        </div>
      </div>
      <JoursInterventionSelector
        selectedDays={selectedDays}
        onChange={handleDaysChange}
        isAbo={true}
      />
      <ResultBar
        detail={`${hm.toFixed(0)}h × 45 DH × ${nbS} pers${ferie ? " × 1,20" : ""}${frequencyDiscount > 0 ? " × 0,90" : ""}${reduction > 0 ? ` × ${(1 - reduction).toFixed(2)}` : ""}`}
        total={`${fmt(total)} DH`} label="Mensuel HT" />
    </div>
  );
}
