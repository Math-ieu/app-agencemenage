import { useState, useEffect } from "react";
import { FormulaBox, B, OptRow, ResultBar, fmt } from "./QuoteShared";
import RemiseSection, { type RemiseValue } from "./RemiseSection";
import type { QuotePrestationLine } from "./QuoteSection";
import JoursInterventionSelector, { getInitialDays, formatDaysSummary, addHoursToTime } from "./JoursInterventionSelector";

const AIRBNB_PRICES: Record<string, { label: string; conciergePrice: number; hostPrice: number; cleaners: number; note?: string }> = {
  '1chambre': { label: 'Studio / 1 chambre', conciergePrice: 130, hostPrice: 180, cleaners: 1 },
  '2chambres': { label: '2 chambres', conciergePrice: 160, hostPrice: 210, cleaners: 1 },
  '3chambres': { label: '3 chambres', conciergePrice: 190, hostPrice: 240, cleaners: 1 },
  '4chambres': { label: '4 chambres', conciergePrice: 220, hostPrice: 270, cleaners: 1 },
  '5chambres': { label: '5 chambres', conciergePrice: 250, hostPrice: 300, cleaners: 1 },
  'villa': { label: 'Villa / Riad', conciergePrice: 300, hostPrice: 400, cleaners: 2, note: '2 femmes de ménage' },
};

interface AirbnbQuoteProps {
  demande: any;
  onPrestationsChange?: (prestations: QuotePrestationLine[], total: number, extra?: Record<string, any>) => void;
  formData?: any;
  setFormData?: (data: any) => void;
  onUpdateDemandeData?: (patch: Record<string, any>) => void;
}

export default function AirbnbQuote({ demande, onPrestationsChange, formData: externalFormData, setFormData: externalSetFormData, onUpdateDemandeData }: AirbnbQuoteProps) {
  const data = externalFormData || demande.formulaire_data || {};

  const isAbo = Boolean(data.frequency === "subscription" || data.is_abonnement || demande.frequency === "abonnement" || (demande.frequency_label && demande.frequency_label !== "une fois"));

  const [selectedDays, setSelectedDays] = useState(() =>
    getInitialDays(data, demande, isAbo)
  );

  useEffect(() => {
    const freshData = externalFormData || demande.formulaire_data || {};
    const parsed = getInitialDays(freshData, demande, isAbo);
    setSelectedDays(parsed);
  }, [demande.id, externalFormData]);

  const handleDaysChange = (newDays: string[]) => {
    setSelectedDays(newDays);
    const daysFormatted = formatDaysSummary(newDays);
    update({
      jours_intervention: newDays,
      jours_passage: daysFormatted,
      jours_intervention_detail: newDays.map(j => ({
        jour: j,
        heure_debut: data.heure || demande.heure_intervention || '11:00',
        heure_fin: addHoursToTime(data.heure || demande.heure_intervention || '11:00', 3)
      })),
    });
  };

  // Read values (V6 RC4 aligned: Hôte 1–2 biens vs Conciergerie 3+ biens, ville Casablanca/Rabat/Marrakech)
  const rawSizeTier = (data.size_tier || data.sizeTier || '1chambre') as string;
  const sizeTier = rawSizeTier === 'studio' ? '1chambre' : rawSizeTier === 'villa_riad' ? 'villa' : rawSizeTier;
  const nbBiensRaw = String(data.nombre_biens || data.nb_biens || '').toLowerCase();
  const isHote = Boolean(
    data.is_hote === true ||
    data.airbnb_profile === 'hote' ||
    nbBiensRaw === '1-2 biens' ||
    nbBiensRaw === '1-2' ||
    nbBiensRaw === '1' ||
    nbBiensRaw === '2'
  );
  const cityRaw = String(data.ville || data.city || demande.ville || 'Casablanca');
  const cityNorm = cityRaw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const isMarrakech = cityNorm === 'marrakech';
  const isNoLinenOrReassort = cityNorm === 'rabat' || isMarrakech;

  const isFarZone = !isMarrakech && Boolean(data.zone_eloignee || data.is_far_zone);
  const reassortType = isNoLinenOrReassort ? 'aucun' : (data.reassort_type || (data.conso ? 'essentiel' : 'aucun'));
  const videoApres = Boolean(data.video_apres);
  const materielFourni = Boolean(data.materiel_fourni);
  const serviceLinge = !isNoLinenOrReassort && Boolean(data.service_linge || (data.linen_sets && data.linen_sets > 0));
  const linenSets = isNoLinenOrReassort ? 0 : Number(data.linen_sets || (serviceLinge ? 1 : 0));

  const tierInfo = AIRBNB_PRICES[sizeTier] || AIRBNB_PRICES['1chambre'];
  const marrakechSurcharge = isMarrakech ? 50 * tierInfo.cleaners : 0;
  const basePrice = (isHote ? tierInfo.hostPrice : tierInfo.conciergePrice) + marrakechSurcharge;
  const sizeLabel = tierInfo.label;

  const farZoneCost = isFarZone ? 50 : 0;
  const reassortCost = reassortType === 'essentiel' ? 49 : reassortType === 'confort' ? 79 : 0;
  const videoCost = videoApres ? 10 : 0;
  const materielCost = materielFourni ? 29 : 0;
  const linenCost = linenSets * 50;

  // V6 RC4 : les remises en % s'appliquent sur la prestation et options agence, jamais sur transport ni linge
  const discountableBase = basePrice + reassortCost + videoCost + materielCost;
  const preRemise = discountableBase + farZoneCost + linenCost;

  // Remise
  const remise: RemiseValue = {
    abonnement: false,
    etenduePct: Number(data.remise_etendue_pct || 0),
    promoCode: data.code_promo || "",
    promoPct: Number(data.code_promo_pct || 0),
  };
  const remiseMontant = Math.round(discountableBase * remise.etenduePct / 100);
  const promoMontant = remise.promoCode ? Math.round((discountableBase - remiseMontant) * remise.promoPct / 100) : 0;
  const total = preRemise - remiseMontant - promoMontant;

  const update = (patch: Record<string, any>) => {
    if (externalSetFormData && externalFormData) {
      externalSetFormData({ ...externalFormData, ...patch });
    }
    if (onUpdateDemandeData) {
      onUpdateDemandeData(patch);
    }
  };
  const setRemise = (v: RemiseValue) => update({ remise_etendue_pct: v.etenduePct, code_promo: v.promoCode, code_promo_pct: v.promoPct });

  const unitSuffix = isHote ? 'DH' : 'DH HT';

  useEffect(() => {
    if (!onPrestationsChange) return;
    const daysFormatted = formatDaysSummary(selectedDays);
    const profileLabel = isHote ? 'Ménage Airbnb Hôte (1–2 biens)' : 'Conciergerie Airbnb (3+ biens)';
    const cityTag = isMarrakech ? ' · Marrakech' : '';
    const prestations: QuotePrestationLine[] = [
      { designation: `${profileLabel} — ${sizeLabel}${cityTag}${daysFormatted ? ` — ${daysFormatted}` : ""}`, montant: basePrice },
    ];
    if (isFarZone) {
      prestations.push({ designation: "Supplément zone éloignée (périphérie)", montant: 50 });
    }
    if (reassortType === 'essentiel') {
      prestations.push({ designation: "Réassort consommables Essentiel (papier, eau, café, thé, savon...)", montant: 49 });
    } else if (reassortType === 'confort') {
      prestations.push({ designation: "Réassort consommables Confort (Essentiel + shampoing, gel douche...)", montant: 79 });
    }
    if (videoApres) {
      prestations.push({ designation: "Vidéo avant / après (preuve filmée)", montant: 10 });
    }
    if (materielFourni) {
      prestations.push({ designation: "Mise à disposition du matériel & produits", montant: 29 });
    }
    if (linenSets > 0) {
      prestations.push({ designation: `Service linge Casablanca — ${linenSets} set(s) (50 DH/set)`, montant: linenCost });
    }
    if (remiseMontant > 0) {
      prestations.push({ designation: `Remise (–${remise.etenduePct}%)`, montant: -remiseMontant, isReduction: true });
    }
    if (promoMontant > 0) {
      prestations.push({ designation: `Code promo ${remise.promoCode} (–${remise.promoPct}%)`, montant: -promoMontant, isReduction: true });
    }
    onPrestationsChange(prestations, total, {
      palier_label: sizeLabel,
      prix_passage: basePrice,
      prix_base: basePrice,
      is_hote: isHote,
      is_b2b_ht: !isHote,
      airbnb_profile: isHote ? 'hote' : 'conciergerie',
      zone_eloignee: isFarZone,
      reassort_type: reassortType,
      video_apres: videoApres,
      materiel_fourni: materielFourni,
      linen_sets: linenSets,
      linen_cost: linenCost,
      jours_intervention: selectedDays,
      jours_passage: daysFormatted,
      jours_intervention_detail: selectedDays.map(j => ({
        jour: j,
        heure_debut: data.heure || demande.heure_intervention || '11:00',
        heure_fin: addHoursToTime(data.heure || demande.heure_intervention || '11:00', 3)
      })),
      reduction: remiseMontant + promoMontant,
      reduction_montant: remiseMontant + promoMontant,
      reduction_pourcentage: remise.etenduePct,
      remise_etendue_pct: remise.etenduePct,
      code_promo: remise.promoCode,
      code_promo_pct: remise.promoPct,
    });
  }, [sizeTier, isHote, isMarrakech, isFarZone, reassortType, videoApres, materielFourni, linenSets, basePrice, total, remiseMontant, promoMontant, selectedDays]);

  const isLinked = !!externalFormData || !!onUpdateDemandeData;

  return (
    <div className="quote-calculator">
      <FormulaBox>
        <B>{isHote ? 'Tarif Ménage Airbnb — Hôte (1–2 biens · TTC)' : 'Tarif Conciergerie Airbnb (3+ biens · DH HT)'}</B>
        {isMarrakech ? ' · Marrakech (+50 DH/intervenante inclus, sans linge ni réassort)' : isNoLinenOrReassort ? ' · Rabat (sans linge ni réassort)' : ' · Casablanca (toutes options)'}
        <br /><span style={{ fontSize: 10, marginTop: 4, display: "block" }}>
          {isLinked
            ? "🔗 Synchronisé — Toute modification est enregistrée sur la demande."
            : "Grille officielle V6 RC4 Airbnb"}
        </span>
      </FormulaBox>

      {/* Profile switcher: Hôte (1-2 biens) vs Conciergerie (3+ biens) */}
      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {[
          { id: 'hote', label: 'Hôte (1–2 biens · TTC)', active: isHote, patch: { is_hote: true, airbnb_profile: 'hote', nombre_biens: '1-2 biens' } },
          { id: 'conciergerie', label: 'Conciergerie (3+ biens · HT)', active: !isHote, patch: { is_hote: false, airbnb_profile: 'conciergerie', nombre_biens: '3 biens' } },
        ].map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={!isLinked}
            onClick={() => update(p.patch)}
            style={{
              flex: 1, padding: "6px 8px", fontSize: 10.5, fontWeight: 700, borderRadius: 6,
              border: `1px solid ${p.active ? "#3B82F6" : "var(--c-bord)"}`,
              background: p.active ? "#EFF6FF" : "transparent",
              color: p.active ? "#1D4ED8" : "inherit",
              cursor: isLinked ? "pointer" : "default",
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Size Tier Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 7, marginBottom: 12 }}>
        {Object.entries(AIRBNB_PRICES).map(([key, item]) => {
          const selected = sizeTier === key;
          const displayPrice = (isHote ? item.hostPrice : item.conciergePrice) + (isMarrakech ? 50 * item.cleaners : 0);
          return (
            <button key={key}
              onClick={() => update({ size_tier: key, sizeTier: key })}
              disabled={!isLinked}
              style={{
                padding: "8px 6px", borderRadius: 8,
                border: `1px solid ${selected ? "#3B82F6" : "var(--c-bord)"}`,
                background: selected ? "#EFF6FF" : "transparent",
                color: selected ? "#1D4ED8" : "inherit", textAlign: "left",
                cursor: isLinked ? "pointer" : "default",
                transition: "all .15s",
              }}>
              <div style={{ fontWeight: 600, fontSize: 11 }}>{item.label}</div>
              <div style={{ fontWeight: 700, fontSize: 12 }}>{displayPrice} {unitSuffix}</div>
              {item.note && <div style={{ fontSize: 9, opacity: 0.8 }}>{item.note}</div>}
            </button>
          );
        })}
      </div>

      {/* Options */}
      {!isMarrakech && (
        <OptRow
          label="Zone éloignée / Périphérie"
          price="+50 DH"
          checked={isFarZone}
          onChange={(v) => update({ zone_eloignee: v, is_far_zone: v })}
        />
      )}

      {!isNoLinenOrReassort && (
        <div style={{ margin: "8px 0", padding: "8px", background: "var(--c-fond-alt, #f8fafc)", borderRadius: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 600, marginBottom: 6 }}>Réassort consommables (Casablanca)</div>
          <div style={{ display: "flex", gap: 6 }}>
            {[
              { id: 'aucun', label: 'Aucun (0 DH)' },
              { id: 'essentiel', label: 'Essentiel (+49 DH)' },
              { id: 'confort', label: 'Confort (+79 DH)' }
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                disabled={!isLinked}
                onClick={() => update({ reassort_type: opt.id, conso: opt.id !== 'aucun' })}
                style={{
                  flex: 1, padding: "5px 4px", fontSize: 10, fontWeight: 600, borderRadius: 5,
                  border: `1px solid ${reassortType === opt.id ? "#3B82F6" : "var(--c-bord)"}`,
                  background: reassortType === opt.id ? "#EFF6FF" : "transparent",
                  color: reassortType === opt.id ? "#1D4ED8" : "inherit"
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <OptRow
        label="Vidéo avant / après"
        price="+10 DH"
        checked={videoApres}
        onChange={(v) => update({ video_apres: v })}
      />

      <OptRow
        label="Mise à disposition du matériel"
        price="+29 DH"
        checked={materielFourni}
        onChange={(v) => update({ materiel_fourni: v })}
      />

      {!isNoLinenOrReassort && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 0", marginBottom: 8, borderTop: "1px dashed var(--c-bord)", paddingTop: 8 }}>
          <span style={{ fontSize: 11, fontWeight: 600 }}>Sets de linge Casablanca (+50 DH/set)</span>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button type="button" disabled={!isLinked} onClick={() => update({ linen_sets: Math.max(0, linenSets - 1), service_linge: linenSets - 1 > 0 })}
              style={{ width: 24, height: 24, borderRadius: 6, border: "1px solid var(--c-bord)", background: "transparent", cursor: isLinked ? "pointer" : "default", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>−</button>
            <span style={{ fontWeight: 700, fontSize: 13, minWidth: 20, textAlign: "center" }}>{linenSets}</span>
            <button type="button" disabled={!isLinked} onClick={() => update({ linen_sets: linenSets + 1, service_linge: true })}
              style={{ width: 24, height: 24, borderRadius: 6, border: "1px solid var(--c-bord)", background: "transparent", cursor: isLinked ? "pointer" : "default", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>+</button>
          </div>
        </div>
      )}

      <JoursInterventionSelector
        selectedDays={selectedDays}
        onChange={handleDaysChange}
        isAbo={isAbo}
        dateStr={demande.date_intervention || demande.date || data.date || data.schedulingDate}
      />

      <RemiseSection isAbo={false} segment={demande.segment} montantBase={discountableBase} value={remise} onChange={setRemise} />

      <ResultBar
        detail={`${sizeLabel}${isMarrakech ? " (Marrakech)" : ""}${isFarZone ? " + Zone éloignée" : ""}${reassortType !== 'aucun' ? ` + Réassort ${reassortType}` : ""}${videoApres ? " + Vidéo" : ""}${materielFourni ? " + Matériel" : ""}${linenSets > 0 ? ` + ${linenSets} set(s) linge` : ""}${remiseMontant > 0 ? ` − ${fmt(remiseMontant)} remise` : ""}${promoMontant > 0 ? ` − ${fmt(promoMontant)} promo` : ""}`}
        total={`${fmt(total)} ${unitSuffix}`}
        label="Prix par intervention"
      />
    </div>
  );
}
