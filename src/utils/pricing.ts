export const SURCHARGE_CITIES = [
    "Bouskoura",
    "Dar Bouazza",
    "Mansouria",
    "Almaz",
    "Sidi Rahal",
    "Benslimane",
    "Mohammédia",
    "Ville Verte"
];

export const CRM_VILLES_LIST = [
    "Casablanca",
    "Rabat",
    "Marrakech",
    "Salé",
    "Temara",
    "Ain Aouda",
    "El Harhoura",
    "Bouskoura",
    "Dar Bouazza",
    "Mansouria",
    "Almaz",
    "Sidi Rahal",
    "Benslimane",
    "Mohammédia",
    "Ville Verte"
];

export const getVilleOptions = (currentVille?: string | null): string[] => {
    const trimmed = (currentVille || "").trim();
    if (!trimmed) return CRM_VILLES_LIST;
    const exists = CRM_VILLES_LIST.some(
        (v) => v.toLowerCase() === trimmed.toLowerCase()
    );
    return exists ? CRM_VILLES_LIST : [trimmed, ...CRM_VILLES_LIST];
};

export const isMarrakechCity = (ville?: string | null): boolean =>
    (ville || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() === "marrakech";

const normalizeZoneKey = (val?: string | null): string =>
    (val || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[’']/g, "'")
        .toLowerCase()
        .trim();

/**
 * Zones +50 DH / intervenante / passage alignées sur le référentiel V6 RC4
 * (19 zones Casablanca, 8 zones Rabat + villes historiques + Marrakech).
 */
export const V6_SURCHARGE_ZONE_NAMES = [
    // Casablanca (+50 DH)
    "aeropole",
    "ain harrouda",
    "bouskoura",
    "dar bouazza",
    "echellalate",
    "errahma",
    "golf city",
    "jack beach",
    "lahraouiyine",
    "mediouna",
    "mohammedia",
    "nouaceur",
    "ouled azzouz",
    "ouled saleh",
    "sapino",
    "tamaris",
    "tit mellil",
    "ville verte",
    "zenata",
    // Rabat (+50 DH)
    "ain atiq",
    "bouknadel",
    "casino — harhoura",
    "casino - harhoura",
    "el menzeh",
    "harhoura",
    "plage des nations",
    "sables d'or",
    "val d'or",
    // Villes périphériques historiques
    "mansouria",
    "almaz",
    "sidi rahal",
    "benslimane",
];

export const isSurchargeZone = (
    ville?: string | null,
    quartier?: string | null,
    explicitZoneFee?: number | null
): boolean => {
    if (explicitZoneFee === 50) return true;
    if (explicitZoneFee === 0) return false;
    if (isMarrakechCity(ville)) return true;
    const vNorm = normalizeZoneKey(ville);
    const qNorm = normalizeZoneKey(quartier);
    const matchesList = (norm: string) =>
        Boolean(norm) &&
        V6_SURCHARGE_ZONE_NAMES.some(
            (z) => norm === z || norm.startsWith(`${z} `) || norm.startsWith(`${z}—`) || norm.startsWith(`${z}-`) || norm.includes(`(${z})`)
        );
    return matchesList(vNorm) || matchesList(qNorm);
};

export const calculateSurchargeMultiplier = (
    dateStr: string,
    _schedulingType: string,
    _fixedTime: string,
    _preferenceHoraire: string,
    holidayMultiplier?: number
): number => {
    if (!dateStr) return 1;

    // Aligné V6 RC4 (v6-pricing.ts & demandes/pricing_engine.py) :
    // aucune majoration soir (+50 %) sur les créneaux >= 18h ; seul un éventuel multiplicateur férié explicite s'applique.
    let multiplier = 1;
    if (holidayMultiplier && holidayMultiplier > 1) {
        multiplier += (holidayMultiplier - 1);
    }

    return multiplier;
};

/**
 * Universal Subscription Discount Rate
 * 1 fois par semaine: 10%
 * 2 fois par semaine: 15%
 * 3 fois par semaine: 15%
 * 4 fois par semaine: 20%
 * 5 fois par semaine: 20%
 * 6 fois par semaine: 25%
 * 7 fois par semaine: 25%
 * 1 fois par mois: 10%
 * 2 fois par mois: 10%
 *
 * Aligné V6 RC4 (CRM-CALC) : Ménage Bureaux applique également 10% dès 1x/semaine (y compris 2h).
 */
export const getSubscriptionDiscountRate = (
    subFrequency?: string,
    _service?: string,
    _duration?: number
): number => {
    if (!subFrequency) return 0.10;

    const val = subFrequency.toLowerCase().replace(/\s+/g, '').replace(/_/g, '');

    let rate = 0.10;

    // Mensuel (1x/mois, 2x/mois, etc.) => 10%
    if (val.includes('mois') || val.includes('mensuel')) {
        rate = 0.10;
    } else if (val.includes('6fois') || val.includes('6/sem') || val.includes('7fois') || val.includes('7/sem')) {
        // 6 or 7 fois par semaine => 25%
        rate = 0.25;
    } else if (val.includes('4fois') || val.includes('4/sem') || val.includes('5fois') || val.includes('5/sem')) {
        // 4 or 5 fois par semaine => 20%
        rate = 0.20;
    } else if (val.includes('2fois') || val.includes('2/sem') || val.includes('3fois') || val.includes('3/sem')) {
        // 2 or 3 fois par semaine => 15%
        rate = 0.15;
    } else if (val.includes('1fois') || val.includes('1/sem') || val.includes('hebdo')) {
        // 1 fois par semaine => 10%
        rate = 0.10;
    }

    return rate;
};

/**
 * Detects if a frequency represents a monthly subscription (1x/mois, 2x/mois, etc.)
 */
export const isMonthlyFrequency = (freq?: string | null): boolean => {
    if (!freq) return false;
    const str = String(freq).toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
    return str.includes('mois') || str.includes('month') || str.includes('bihebdomadaire');
};

/**
 * Returns the theoretical monthly passages count for existing monthly frequencies:
 * - 1 fois par mois -> 1
 * - 2 fois par mois / bi-hebdomadaire / tous les 15j -> 2
 */
export const getMonthlyFrequencyCount = (freq?: string | null): number => {
    if (!freq) return 1;
    const str = String(freq).toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
    if (str.includes('2fois') || str.includes('2/mois') || str.includes('2mois') || str.includes('bihebdomadaire')) {
        return 2;
    }
    return 1;
};

/**
 * Canonical helper to retrieve the start date of a demand or subscription.
 * Strictly adheres to the priority:
 * 1. formulaire_data.date_demarrage
 * 2. formulaire_data.date_debut
 * 3. planning.date_debut
 * 4. date_intervention
 * 5. formulaire_data.date
 * 6. formulaire_data.schedulingDate
 * 7. created_at (YYYY-MM-DD)
 */
export const getDemandeStartDate = (demande?: any): string => {
    if (!demande) return '';
    const fd = (demande.formulaire_data as any) || {};
    const planning = (demande as any).planning || {};

    // For child demands (demandes filles d'un abonnement), the date of the intervention is strictly its own date_intervention
    if (demande.parent_demande) {
        const childDate = demande.date_intervention || fd.date || fd.date_reservation || fd.date_demarrage || fd.date_debut || (demande.created_at ? String(demande.created_at).slice(0, 10) : '');
        if (childDate) {
            const str = String(childDate).trim();
            if (str.includes('T')) return str.split('T')[0];
            return str.slice(0, 10);
        }
    }

    const rawDate =
        fd.date_reservation ||
        fd.date_demarrage ||
        fd.date_debut ||
        planning.date_debut ||
        demande.date_intervention ||
        fd.date ||
        fd.schedulingDate ||
        (demande.created_at ? String(demande.created_at).slice(0, 10) : '');
    if (!rawDate) return '';
    const str = String(rawDate).trim();
    if (str.includes('T')) return str.split('T')[0];
    if (str.includes('/')) {
        const parts = str.split('/');
        if (parts.length === 3) {
            const [d, m, y] = parts;
            return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
        }
    }
    return str.slice(0, 10);
};

/**
 * Extrait et formate l'heure d'intervention (ex: "14h00", "09h30").
 */
export const formatInterventionTime = (timeStr?: string | null): string | null => {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const trimmed = timeStr.trim();
    if (!trimmed || trimmed === '—' || trimmed === '-' || trimmed === 'null' || trimmed === 'undefined') return null;

    const match = trimmed.match(/^(\d{1,2})(?:[:hH](\d{2}))?(?::\d{2})?/);
    if (match) {
        const hours = match[1].padStart(2, '0');
        const minutes = match[2] || '00';
        return `${hours}h${minutes}`;
    }

    return trimmed;
};

export const getDemandeStartTime = (demande?: any): string | null => {
    if (!demande) return null;
    const fd = (demande.formulaire_data as any) || {};
    const planning = (demande as any).planning || {};

    const rawTime =
        demande.heure_intervention ||
        fd.heure ||
        fd.heure_intervention ||
        fd.schedulingTime ||
        planning.heure_debut ||
        null;

    if (rawTime) {
        const formatted = formatInterventionTime(String(rawTime));
        if (formatted) return formatted;
    }

    const rawDate = demande.date_intervention || fd.date;
    if (rawDate && typeof rawDate === 'string' && rawDate.includes('T')) {
        const timePart = rawDate.split('T')[1];
        if (timePart && !timePart.startsWith('00:00:00') && !timePart.startsWith('00:00')) {
            return formatInterventionTime(timePart.slice(0, 5));
        }
    }

    return null;
};

export interface PricingInput {
    service: string;
    duree: number;
    nb_intervenants: number;
    frequence: string;
    produits: boolean;
    torchons: boolean;
    ville: string;
    city?: string;
    quartier?: string;
    zone_fee?: number | null;
    zone_fee_ht?: number | null;
    nombre_biens?: string;
    nb_biens?: string;
    is_hote?: boolean;
    airbnb_profile?: string;
    date: string;
    date_reservation?: string;
    date_demarrage?: string;
    date_debut?: string;
    jours_passage?: any;
    jours_intervention?: any;
    jours_intervention_detail?: any;
    tarif_horaire?: number;
    tarif_base?: number;
    rate?: number;
    scheduling_type: string;
    heure: string;
    preference_horaire: string;
    surface?: number | string;
    formula?: 'A' | 'B';
    size_tier?: string;
    sizeTier?: string;
    conso?: boolean;
    linen_sets?: number;
    linenSets?: number;
    zone_eloignee?: boolean;
    is_far_zone?: boolean;
    reassort_type?: string;
    video_apres?: boolean;
    materiel_fourni?: boolean;
    service_linge?: boolean;
    rooms?: any;
    taux_reduction?: number;
    grand_enabled?: boolean;
    grand_people?: number;
    grand_hours?: number;
    grand_months?: string;
    transport_total?: number | null;
    price_excludes_travel?: boolean;
    tax_mode?: string;
}

export const calculateTotalPrice = (input: PricingInput): number | 'Sur devis' => {
    const {
        service,
        duree,
        nb_intervenants,
        frequence,
        produits,
        torchons,
        ville,
        date,
        scheduling_type,
        heure,
        preference_horaire,
        surface
    } = input;

    const normalizeService = (str: string) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const serviceLower = normalizeService(service);

    // Services "Sur Devis" by default
    const surDevisServices = [
        'post-sinistre',
        'post sinistre',
        'auxiliaire de vie',
        'fin de chantier',
        'fin chantier',
        'nettoyage fin de chantier',
        'garde malade',
        'placement & gestion',
        'placement et gestion',
        'gestion rh',
        'gestion 360',
        'personnel de menage dedie',
        'personnel de ménage dédié',
        'nettoyage cle en main',
        'nettoyage clé en main'
    ];

    if (surDevisServices.some(s => serviceLower.includes(s))) {
        return 'Sur devis';
    }

    // Common options and surcharges (aligné V6 RC4 : ville + quartier + zone_fee)
    const explicitZoneFee = typeof input.zone_fee === 'number'
        ? input.zone_fee
        : (typeof input.zone_fee_ht === 'number' ? input.zone_fee_ht : null);
    const hasZoneSurcharge = isSurchargeZone(ville, input.quartier, explicitZoneFee);
    const locationSurcharge = hasZoneSurcharge ? 50 : 0;
    const multiplier = calculateSurchargeMultiplier(date, scheduling_type, heure, preference_horaire);

    // Subscriptions setup
    const isSubscription = frequence.toLowerCase().includes('mensuel') || 
                           frequence.toLowerCase().includes('abonnement') || 
                           frequence.toLowerCase().includes('semaine') || 
                           frequence.toLowerCase().includes('mois') ||
                           frequence.includes('/');
    const isOneShot = frequence.toLowerCase().includes('une fois') || frequence.toLowerCase() === 'oneshot' || frequence === '';

    let visitsPerWeek = 1;
    if (isSubscription && !isOneShot) {
        const freqNorm = frequence.toLowerCase().replace(/\s+/g, '').replace(/_/g, '');
        if (freqNorm.includes('7/sem') || freqNorm.includes('7foisparsemaine') || freqNorm.includes('7fois/sem')) visitsPerWeek = 7;
        else if (freqNorm.includes('6/sem') || freqNorm.includes('6foisparsemaine') || freqNorm.includes('6fois/sem')) visitsPerWeek = 6;
        else if (freqNorm.includes('5/sem') || freqNorm.includes('5foisparsemaine') || freqNorm.includes('5fois/sem')) visitsPerWeek = 5;
        else if (freqNorm.includes('4/sem') || freqNorm.includes('4foisparsemaine') || freqNorm.includes('4fois/sem')) visitsPerWeek = 4;
        else if (freqNorm.includes('3/sem') || freqNorm.includes('3foisparsemaine') || freqNorm.includes('3fois/sem')) visitsPerWeek = 3;
        else if (freqNorm.includes('2/sem') || freqNorm.includes('2foisparsemaine') || freqNorm.includes('2fois/sem')) visitsPerWeek = 2;
        else if (freqNorm.includes('1/sem') || freqNorm.includes('1foisparsemaine') || freqNorm.includes('1fois/sem') || freqNorm.includes('hebdo')) visitsPerWeek = 1;
        else if (freqNorm.includes('1/mois') || freqNorm.includes('1foisparmois')) visitsPerWeek = 0.25;
        else if (freqNorm.includes('2/mois') || freqNorm.includes('2foisparmois') || freqNorm.includes('bihebdomadaire')) visitsPerWeek = 0.5;
        else if (freqNorm.includes('3/mois') || freqNorm.includes('3foisparmois')) visitsPerWeek = 0.75;
        else if (freqNorm.includes('4/mois') || freqNorm.includes('4foisparmois')) visitsPerWeek = 1;
    }

    let dynamicPassages = 0;
    const effectiveStartDate = input.date_reservation || input.date_demarrage || input.date_debut || input.date;
    if (isSubscription && !isOneShot) {
        const dummyDemande = {
            id: (input as any)?.id,
            formulaire_data: input,
            frequency_label: frequence,
            date_intervention: effectiveStartDate,
            date_demarrage: effectiveStartDate,
            jours_passage: input.jours_passage || input.jours_intervention,
            jours_intervention_detail: input.jours_intervention_detail
        };
        // Aligné V6 RC4 : compter les occurrences réelles du mois de démarrage (y compris les mois à 5 occurrences)
        dynamicPassages = getDynamicMonthPassagesCount(dummyDemande, [], effectiveStartDate);
    }
    const numPassages = dynamicPassages > 0 ? dynamicPassages : (visitsPerWeek * 4);

    // 1. Post-Déménagement (Fixed tiered pricing)
    if (serviceLower.includes('post-demenagement') || serviceLower.includes('post demenagement') || serviceLower.includes('demenagement')) {
        const s = Number(surface) || 0;
        let basePrice = 0;
        if (s <= 50) basePrice = 590;
        else if (s <= 80) basePrice = 890;
        else if (s <= 120) basePrice = 1290;
        else if (s <= 180) basePrice = 1790;
        else if (s <= 250) basePrice = 2490;
        else return 'Sur devis';

        const corePrice = basePrice * multiplier;
        return Math.round(corePrice);
    }

    // 1.5. Ménage Airbnb (Aligné V6 RC4 : Hôte 1–2 biens vs Conciergerie 3+ biens, Marrakech +50/intervenante, Casablanca-only linge & réassort)
    if (serviceLower.includes('airbnb') || serviceLower.includes('air bnb')) {
        const AIRBNB_CONCIERGERIE_RATES: Record<string, number> = {
            studio: 130,
            '1ch': 130,
            '1chambre': 130,
            '2ch': 160,
            '2chambres': 160,
            '2chambresDoubleSDB': 160,
            '3ch': 190,
            '3chambres': 190,
            '4ch': 220,
            '4chambres': 220,
            '5ch': 250,
            '5chambres': 250,
            villa: 300,
            villa_riad: 300,
        };
        const AIRBNB_HOTE_RATES: Record<string, number> = {
            studio: 180,
            '1ch': 180,
            '1chambre': 180,
            '2ch': 210,
            '2chambres': 210,
            '2chambresDoubleSDB': 210,
            '3ch': 240,
            '3chambres': 240,
            '4ch': 270,
            '4chambres': 270,
            '5ch': 300,
            '5chambres': 300,
            villa: 400,
            villa_riad: 400,
        };

        const sizeTier = (input.size_tier || input.sizeTier || '1chambre') as string;
        const nbBiensRaw = String(input.nombre_biens || input.nb_biens || '').toLowerCase();
        const isHote = Boolean(
            input.is_hote === true ||
            input.airbnb_profile === 'hote' ||
            nbBiensRaw === '1-2 biens' ||
            nbBiensRaw === '1-2' ||
            nbBiensRaw === '1' ||
            nbBiensRaw === '2'
        );
        const cityNorm = String(ville || input.ville || input.city || 'Casablanca')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .trim()
            .toLowerCase();
        const isMarrakech = cityNorm === 'marrakech';
        const isNoLinenOrReassort = cityNorm === 'rabat' || isMarrakech;
        const isVilla = sizeTier === 'villa' || sizeTier === 'villa_riad';

        const baseGrid = isHote ? AIRBNB_HOTE_RATES : AIRBNB_CONCIERGERIE_RATES;
        const basePrice = (baseGrid[sizeTier] ?? (isHote ? 180 : 130)) + (isMarrakech ? (isVilla ? 100 : 50) : 0);

        let singleVisitPrice = basePrice;

        // Zone éloignée (+50 DH hors Marrakech où le déplacement est déjà inclus dans la grille)
        if (!isMarrakech && (input.zone_eloignee || input.is_far_zone || locationSurcharge > 0)) {
            singleVisitPrice += 50;
        }

        // Réassort consommables (+49 DH Essentiel, +79 DH Confort — Casablanca uniquement)
        if (!isNoLinenOrReassort) {
            const reassortType = input.reassort_type || (input.conso ? 'essentiel' : 'aucun');
            if (reassortType === 'essentiel') {
                singleVisitPrice += 49;
            } else if (reassortType === 'confort') {
                singleVisitPrice += 79;
            }
        }

        // Vidéo avant/après (+10 DH)
        if (input.video_apres) {
            singleVisitPrice += 10;
        }

        // Matériel fourni (+29 DH)
        if (input.materiel_fourni) {
            singleVisitPrice += 29;
        }

        // Service Linge (+50 DH / set — Casablanca uniquement)
        if (!isNoLinenOrReassort) {
            const linenSets = Number(input.linen_sets || (input.service_linge ? 1 : 0));
            if (linenSets > 0) {
                singleVisitPrice += linenSets * 50;
            }
        }

        if (isSubscription && !isOneShot) {
            return Math.round(singleVisitPrice * numPassages * multiplier);
        } else {
            return Math.round(singleVisitPrice * multiplier);
        }
    }

    // 3. Ménage Bureaux — base 60 DH HT/h ; produits/torchons en option flat + déplacement Marrakech/zone
    if (serviceLower.includes('bureaux') || serviceLower.includes('bureau')) {
        const customRate = Number((input as any).tarif_horaire || (input as any).tarif_base || (input as any).rate);
        const baseRate = customRate > 0 ? customRate : 60;
        const est = input.surface ? estimateResources(serviceLower, input) : null;
        const effDuree = Number(duree) > 0 ? Math.max(Number(duree), isSubscription && !isOneShot ? 2 : 4) : (est ? est.duration : 2);
        const effPeople = Number(nb_intervenants) > 0 ? Number(nb_intervenants) : (est ? est.people : 1);
        const optionsPerVisit = (produits ? 90 : 0) + (torchons ? 40 : 0);
        const laborPerVisit = effDuree * effPeople * baseRate * multiplier;
        const travelFeePerInterv = (hasZoneSurcharge || input.zone_eloignee || input.is_far_zone) ? 50 : 0;

        if (isSubscription && !isOneShot) {
            const laborMonthly = laborPerVisit * numPassages;
            const discountRate = (input.taux_reduction !== undefined && input.taux_reduction !== null)
                ? (Number(input.taux_reduction) / 100)
                : getSubscriptionDiscountRate(frequence, serviceLower, effDuree);
            const discountAmount = laborMonthly * discountRate; // remise sur la main-d'œuvre uniquement
            const travelTotal = input.price_excludes_travel
                ? 0
                : (travelFeePerInterv > 0
                    ? numPassages * effPeople * travelFeePerInterv
                    : (typeof input.transport_total === 'number' ? input.transport_total : 0));
            // Aligné V6 RC4 (CRM-CALC) : en Ménage Bureaux, les produits (+90 DH HT) sont facturés par passage (identique au site)
            const optionsTotal = optionsPerVisit * numPassages;
            return Math.round(laborMonthly - discountAmount + optionsTotal + travelTotal);
        } else {
            const travelTotal = input.price_excludes_travel
                ? 0
                : (travelFeePerInterv > 0
                    ? effPeople * travelFeePerInterv
                    : (typeof input.transport_total === 'number' ? input.transport_total : 0));
            return Math.round(laborPerVisit + optionsPerVisit + travelTotal);
        }
    }

    // 4. Fin de chantier (Surface * 15 DH/m², min 1500 DH)
    if (serviceLower.includes('fin de chantier') || serviceLower.includes('fin chantier')) {
        const s = Number(surface) || 0;
        if (s <= 0) return 'Sur devis';
        const baseRaw = s * 15;
        const base = Math.max(baseRaw, 1500);
        return Math.round(base * multiplier);
    }

    // 5. Post-Sinistre (Surface * 28 DH/m², min 1200 DH)
    if (serviceLower.includes('post-sinistre') || serviceLower.includes('post sinistre')) {
        const s = Number(surface) || 0;
        if (s <= 0) return 'Sur devis';
        const baseRaw = s * 28;
        const base = Math.max(baseRaw, 1200);
        return Math.round(base * multiplier);
    }

    // 6. Ménage Standard, Grand Ménage (aligné V6 RC4 : min 4h pour Standard ET Grand ménage autonome)
    if (serviceLower.includes('menage standard') || serviceLower.includes('grand menage')) {
        const isGrand = serviceLower.includes('grand menage');
        const customRate = Number((input as any).tarif_horaire || (input as any).tarif_base || (input as any).rate);
        const baseRate = customRate > 0 ? customRate : (isGrand ? 70 : 60);
        const minHours = 4;

        // Auto-derive from surface if surface is specified (Grand Ménage / Post-Déménagement)
        const est = (isGrand || input.surface) ? estimateResources(serviceLower, input) : null;
        const effDuree = Number(duree) > 0 ? Math.max(Number(duree), minHours) : (est ? est.duration : minHours);
        const effPeople = Number(nb_intervenants) > 0 ? Number(nb_intervenants) : (est ? est.people : 1);
        const travelFeePerInterv = (hasZoneSurcharge || input.zone_eloignee || input.is_far_zone) ? 50 : 0;

        let totalServicePrice = 0;
        let travelTotal = 0;

        if (isSubscription && !isOneShot) {
            const discountRate = (input.taux_reduction !== undefined && input.taux_reduction !== null)
                ? (Number(input.taux_reduction) / 100)
                : getSubscriptionDiscountRate(frequence, serviceLower, effDuree);

            // Respecter grand_months ('recurring' | 'current' | 'next') par rapport au mois de démarrage
            const gMonths = (input.grand_months || 'recurring').toLowerCase();
            let grandAppliesToActiveMonth = true;
            if (gMonths === 'current' || gMonths === 'next') {
                const now = new Date();
                const startParsed = effectiveStartDate ? new Date(`${String(effectiveStartDate).slice(0, 10)}T12:00:00`) : now;
                const isStartInCurrentMonth = !isNaN(startParsed.getTime()) &&
                    startParsed.getFullYear() === now.getFullYear() &&
                    startParsed.getMonth() === now.getMonth();
                grandAppliesToActiveMonth = (gMonths === 'current' && isStartInCurrentMonth) ||
                    (gMonths === 'next' && !isStartInCurrentMonth);
            }

            const hasIntegratedGrand = !isGrand && Boolean(input.grand_enabled) && numPassages >= 1 && grandAppliesToActiveMonth;
            const grandCount = hasIntegratedGrand ? 1 : 0;
            const standardCount = Math.max(0, numPassages - grandCount);
            const grandPeople = hasIntegratedGrand ? Math.max(2, Number(input.grand_people || effPeople)) : 0;
            const grandHours = hasIntegratedGrand ? Math.max(4, Number(input.grand_hours || effDuree)) : 0;

            const standardLabor = standardCount * effDuree * baseRate * effPeople * (1 - discountRate);
            const grandLabor = grandCount * grandPeople * grandHours * 70 * (1 - discountRate);
            totalServicePrice = (standardLabor + grandLabor) * multiplier;

            if (!input.price_excludes_travel) {
                if (travelFeePerInterv > 0) {
                    travelTotal = (standardCount * effPeople + grandCount * grandPeople) * travelFeePerInterv;
                } else if (typeof input.transport_total === 'number') {
                    travelTotal = input.transport_total;
                }
            }
        } else {
            totalServicePrice = effDuree * baseRate * effPeople * multiplier;
            if (!input.price_excludes_travel) {
                travelTotal = travelFeePerInterv > 0
                    ? (effPeople * travelFeePerInterv)
                    : (typeof input.transport_total === 'number' ? input.transport_total : 0);
            }
        }

        let price = totalServicePrice + travelTotal;
        if (produits) price += 90;
        if (torchons) price += 40;

        return Math.round(price);
    }

    return 'Sur devis';
};

export const estimateResources = (service: string, input: any): { duration: number, people: number } | null => {
    const normalizeService = (str: string) => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const serviceLower = normalizeService(service);

    if (serviceLower.includes('bureau') || serviceLower.includes('bureaux')) {
        const surf = String(input.surface || '');
        if (surf === '0-70' || surf === '70' || Number(surf) <= 70) return { duration: 2, people: 1 };
        if (surf === '71-150' || surf === '150' || (Number(surf) > 70 && Number(surf) <= 150)) return { duration: 4, people: 1 };
        if (surf === '151-300' || surf === '300' || (Number(surf) > 150 && Number(surf) <= 300)) return { duration: 4, people: 2 };
        return { duration: 8, people: 2 };
    }

    if (serviceLower.includes('menage standard') || serviceLower.includes('airbnb')) {
        const rooms = input.rooms || {};
        const roomsSelected = Object.values(rooms).some(count => (count as number) > 0);

        if (roomsSelected) {
            const roomTimes: Record<string, number> = {
                cuisine: 45,
                suiteAvecBain: 75,
                suiteSansBain: 45,
                salleDeBain: 30,
                chambre: 40,
                salonMarocain: 35,
                salonEuropeen: 35,
                toilettesLavabo: 25,
                rooftop: 30,
                escalier: 25
            };

            let totalMinutes = 0;
            Object.entries(rooms).forEach(([key, count]) => {
                totalMinutes += (roomTimes[key] || 0) * (count as number);
            });

            const calculatedHours = Math.ceil(totalMinutes / 60);
            return { duration: Math.max(4, calculatedHours), people: 1 };
        }
        
        // Default for standard/airbnb if no rooms
        return { duration: 4, people: 1 };
    }

    if (serviceLower.includes('grand menage') || 
        serviceLower.includes('fin de chantier') || 
        serviceLower.includes('post-sinistre') || 
        serviceLower.includes('post-demenagement') ||
        serviceLower.includes('demenagement')) {
        
        const surface = Number(input.surface) || 0;
        if (surface <= 70) return { duration: 6, people: 1 };
        if (surface <= 150) return { duration: 6, people: 2 };
        if (surface < 300) return { duration: 8, people: 2 };
        return { duration: 8, people: 3 };
    }

    return null;
};

export const calculateSinglePassagePrice = (demande: any): number => {
    if (!demande) return 200;

    if (demande.formulaire_data?.prix_unitaire && Number(demande.formulaire_data.prix_unitaire) > 0) {
        return Number(demande.formulaire_data.prix_unitaire);
    }

    const formData = demande.formulaire_data || {};
    const service = String(demande.service || demande.type_prestation || formData.type_prestation || formData.service || '').toLowerCase();

    // Options (produits ménagers +90 DH, torchons +40 DH)
    const produits = Boolean(
        demande.avec_produit ||
        formData.produits_inclus ||
        formData.produits ||
        formData.avec_produit ||
        (typeof formData.options === 'object' && formData.options?.produits)
    );
    const torchons = Boolean(
        formData.torchons_inclus ||
        formData.torchons ||
        (typeof formData.options === 'object' && formData.options?.torchons)
    );
    const options = (produits ? 90 : 0) + (torchons ? 40 : 0);

    // 1. Ménage Bureaux
    if (service.includes('bureau') || service.includes('bureaux')) {
        const duree = Number(demande.nb_heures || formData.duree) || 4;
        const nbPersonnes = Math.max(1, Number(demande.nb_intervenants || formData.nb_personnes || formData.nb_intervenants) || 1);
        const baseRate = Number(formData.tarif_horaire) || 60;
        return Math.round(duree * baseRate * nbPersonnes + options);
    }

    // 2. Ménage Airbnb (Conciergerie)
    if (service.includes('airbnb') || service.includes('air bnb')) {
        const AIRBNB_CONCIERGERIE_RATES: Record<string, number> = {
            studio: 130,
            '1chambre': 130,
            '2chambres': 160,
            '2chambresDoubleSDB': 160,
            '3chambres': 190,
            '4chambres': 220,
            '5chambres': 250,
            villa: 300
        };
        const sizeTier = String(formData.size_tier || formData.sizeTier || '1chambre');
        const basePrice = Number(formData.prix_unitaire || formData.prix_passage || formData.prix_base) || (AIRBNB_CONCIERGERIE_RATES[sizeTier] ?? 130);
        let singlePrice = basePrice;
        if (formData.zone_eloignee || formData.is_far_zone) singlePrice += 50;
        const reassortType = formData.reassort_type || (formData.conso ? 'essentiel' : 'aucun');
        if (reassortType === 'essentiel') singlePrice += 49;
        else if (reassortType === 'confort') singlePrice += 79;
        if (formData.video_apres) singlePrice += 10;
        if (formData.materiel_fourni) singlePrice += 29;
        const linenSets = Number(formData.linen_sets || (formData.service_linge ? 1 : 0));
        if (linenSets > 0) singlePrice += linenSets * 50;

        return Math.round(singlePrice);
    }

    // 3. Post-Déménagement
    if (service.includes('demenagement') || service.includes('déménagement')) {
        const basePrice = Number(formData.base_price || formData.prix_base) || 890;
        return Math.round(basePrice);
    }

    // 4. Standard / Grand Ménage / Autres services (aligné V6 RC4 : min 4h pour Grand ménage aussi)
    const isGrand = service.includes('grand');
    const baseRate = Number(formData.tarif_horaire) || (isGrand ? 70 : 60);
    const minHours = 4;
    const duree = Math.max(Number(demande.nb_heures || formData.duree) || 0, minHours);
    const nbPersonnes = Math.max(1, Number(demande.nb_intervenants || formData.nb_personnes || formData.nb_intervenants) || 1);

    const labor = duree * baseRate * nbPersonnes;
    return Math.round(labor + options);
};

/**
 * Calcul de la facture à partir du devis (source unique de vérité).
 *
 * Le devis total est stocké dans formulaire_data.total / demande.prix
 * par QuoteSection → handleQuoteUpdate lors de la préparation du devis.
 *
 * Le prix unitaire est dérivé : devisTotal / passagesBase.
 * Si le mois en cours a un nombre de passages différent (prorata),
 * le montant est ajusté proportionnellement.
 */
export interface DevisDiscountInfo {
    /** Montant brut total de base du devis (avant réduction) */
    montantBrutBase: number;
    /** Montant de la réduction sur la base devis */
    reductionAmountBase: number;
    /** Pourcentage de réduction (ex: 10 pour 10%) */
    reductionPct: number;
    /** Libellé de la réduction (ex: "10%") */
    reductionLabel: string;
    /** Montant net HT du devis */
    devisTotal: number;
    /** Prix unitaire brut (avant réduction) par passage */
    prixUnitaireBrut: number;
    /** Prix unitaire net (après réduction) par passage */
    prixUnitaireNet: number;
    /** Passages de base du devis */
    passagesBase: number;
}

/**
 * Helper to determine strictly if a demande record is a subscription (abonnement)
 * and NOT a single passage ('une fois' / 'oneshot' / 'ponctuel').
 */
export const isAbonnementDemande = (demande: any, allDemandes: any[] = []): boolean => {
    if (!demande) return false;
    if (demande.parent_demande) return false; // Child interventions are not subscription contracts

    const hasChildren = allDemandes.some(c => Number(c.parent_demande) === Number(demande.id));
    if (hasChildren) return true;

    const freq = String(demande.frequency || '').toLowerCase().trim();
    const freqLabel = String(demande.frequency_label || '').toLowerCase().trim();
    const formFreq = String((demande.formulaire_data as any)?.frequence || '').toLowerCase().trim();
    const formFrequency = String((demande.formulaire_data as any)?.frequency || '').toLowerCase().trim();
    const typeDemande = String(demande.type_demande || '').toLowerCase().trim();

    // Strict exclusion: explicit one-shot / single passage indicators
    if (
        freq === 'oneshot' ||
        freq === 'one-shot' ||
        freq === 'once' ||
        freq === 'une fois' ||
        freqLabel === 'oneshot' ||
        freqLabel === 'une fois' ||
        freqLabel.includes('une fois') ||
        formFreq === 'oneshot' ||
        formFreq === 'one-shot' ||
        formFreq === 'une fois' ||
        formFrequency === 'oneshot' ||
        formFrequency === 'une fois' ||
        typeDemande === 'ponctuel' ||
        typeDemande === 'oneshot'
    ) {
        return false;
    }

    // Must match subscription indicators
    return (
        freq === 'abonnement' ||
        freq === 'subscription' ||
        formFrequency === 'abonnement' ||
        formFrequency === 'subscription' ||
        formFreq === 'abonnement' ||
        formFreq === 'subscription' ||
        typeDemande === 'abonnement' ||
        freqLabel.includes('/sem') ||
        freqLabel.includes('semaine') ||
        freqLabel.includes('mois') ||
        formFreq.includes('/sem') ||
        formFreq.includes('semaine') ||
        formFreq.includes('mois') ||
        (freq === 'abonnement' && Boolean((demande.formulaire_data as any)?.subFrequency))
    );
};

/**
 * Returns a subscription frequency label, ensuring it never outputs 'Une fois'.
 */
export const getCleanAboFrequencyLabel = (demande: any, jours: string[] = []): string => {
    const raw = String(demande?.frequency_label || (demande?.formulaire_data as any)?.frequence_label || (demande?.formulaire_data as any)?.frequence || '').trim();
    const lower = raw.toLowerCase();

    if (!raw || lower.includes('une fois') || lower.includes('oneshot') || lower === 'once') {
        const subFreq = String((demande?.formulaire_data as any)?.subFrequency || '').toLowerCase();
        if (subFreq.includes('mois') || subFreq.includes('month') || subFreq.includes('bihebdomadaire')) {
            return subFreq.includes('2') || subFreq.includes('bihebdomadaire') ? '2 fois / mois' : '1 fois / mois';
        }
        if (jours.length > 0) return `${jours.length}×/semaine`;
        if (subFreq.includes('1')) return '1×/semaine';
        if (subFreq.includes('2')) return '2×/semaine';
        if (subFreq.includes('3')) return '3×/semaine';
        if (subFreq.includes('4')) return '4×/semaine';
        if (subFreq.includes('5')) return '5×/semaine';
        return 'Abonnement';
    }

    if (lower.includes('mois') || lower.includes('month') || lower.includes('bihebdomadaire')) {
        return (lower.includes('2') || lower.includes('bihebdomadaire')) ? '2 fois / mois' : '1 fois / mois';
    }

    if (lower.includes('/sem') || lower.includes('semaine')) {
        return raw;
    }

    if (jours.length > 0) {
        return `${jours.length}×/semaine`;
    }

    return raw === 'abonnement' ? 'Abonnement' : raw;
};

export const getDevisDiscountDetails = (demande: any, monthIndex?: number): DevisDiscountInfo => {
    if (!demande) {
        return {
            montantBrutBase: 0,
            reductionAmountBase: 0,
            reductionPct: 0,
            reductionLabel: '',
            devisTotal: 0,
            prixUnitaireBrut: 0,
            prixUnitaireNet: 0,
            passagesBase: 4
        };
    }

    const formData = demande.formulaire_data || {};
    const devisStartDate = getDemandeStartDate(demande);
    const devisMonthPassages = getDynamicMonthPassagesCount(demande, [], devisStartDate);
    const passagesBase = devisMonthPassages > 0 ? devisMonthPassages : (getContractBaselinePassages(demande) || 4);
    const devisTotal = getDevisAmount(demande);

    const isSubscription = isAbonnementDemande(demande);

    let reductionPct = 0;
    let reductionAmountBase = 0;
    let montantBrutBase = 0;
    let reductionLabel = '';

    // 1. Explicit base price in form data
    const explicitPrixBase = Number(formData.prix_base || formData.prixBase || formData.montant_brut);
    const explicitRemiseDh = Number(formData.remise_dh || formData.reduction_montant || formData.remise || formData.reduction);
    const explicitRemisePct = Number(formData.remise_pct || formData.reduction_pourcentage || formData.reduction_abonnement || formData.taux_reduction || formData.code_promo_pct);

    if (explicitPrixBase > 0 && devisTotal > 0) {
        montantBrutBase = explicitPrixBase;
        reductionAmountBase = Math.max(0, Math.round((montantBrutBase - devisTotal) * 100) / 100);
        reductionPct = Math.round((reductionAmountBase / montantBrutBase) * 100);
        reductionLabel = explicitRemisePct > 0 ? `${explicitRemisePct}%` : (reductionPct > 0 ? `${reductionPct}%` : '');
    } else if (explicitRemisePct > 0 && devisTotal > 0) {
        reductionPct = explicitRemisePct;
        montantBrutBase = Math.round((devisTotal / (1 - reductionPct / 100)) * 100) / 100;
        reductionAmountBase = Math.round((montantBrutBase - devisTotal) * 100) / 100;
        reductionLabel = `${reductionPct}%`;
    } else if (explicitRemiseDh > 0 && devisTotal > 0) {
        reductionAmountBase = explicitRemiseDh;
        montantBrutBase = Math.round((devisTotal + explicitRemiseDh) * 100) / 100;
        reductionPct = Math.round((reductionAmountBase / montantBrutBase) * 100);
        reductionLabel = reductionPct > 0 ? `${reductionPct}%` : `${reductionAmountBase} DH`;
    } else if (isSubscription && devisTotal > 0) {
        // Le montant brut de base est calculé AVANT réduction 10% (ex: 1080 / 0.9 = 1200 DH)
        montantBrutBase = Math.round((devisTotal / 0.9) * 100) / 100;
        if (monthIndex === undefined || monthIndex === 0) {
            // Remise 10% automatique UNIQUEMENT pour le premier mois (Mois 1)
            reductionPct = 10;
            reductionAmountBase = Math.round((montantBrutBase - devisTotal) * 100) / 100;
            reductionLabel = '10%';
        } else {
            // À partir du Mois 2 : pas de remise automatique forcée
            reductionPct = 0;
            reductionAmountBase = 0;
            reductionLabel = '';
        }
    } else {
        montantBrutBase = devisTotal;
        reductionAmountBase = 0;
        reductionPct = 0;
        reductionLabel = '';
    }

    const singlePassageCalculated = calculateSinglePassagePrice(demande);
    const prixUnitaireBrut = passagesBase > 0 ? Math.round((montantBrutBase / passagesBase) * 100) / 100 : singlePassageCalculated;
    const prixUnitaireNet = passagesBase > 0 ? Math.round((devisTotal / passagesBase) * 100) / 100 : devisTotal;

    return {
        montantBrutBase,
        reductionAmountBase,
        reductionPct,
        reductionLabel,
        devisTotal,
        prixUnitaireBrut,
        prixUnitaireNet,
        passagesBase
    };
};

export interface DevisInvoiceResult {
    /** Montant total HT du devis (base mensuelle complète) */
    devisTotal: number;
    /** Nombre de passages de base du devis (ex: 8 pour 2/sem × 4) */
    passagesBase: number;
    /** Prix unitaire dérivé du devis = devisTotal / passagesBase */
    prixUnitaireDevis: number;
    /** Passages facturables ce mois (après déduction des récupérées) */
    passagesFacturables: number;
    /** Montant brut HT (PU × passages facturables) */
    montantBrut: number;
    /** Remise additionnelle en DH */
    remiseDh: number;
    /** Montant HT après remise */
    montantHT: number;
    /** Taux TVA en % */
    tvaPct: number;
    /** Montant TVA */
    tvaAmount: number;
    /** Total TTC final */
    totalTTC: number;
}

/**
 * Extraie et unifie le montant de référence du devis (montant_devis).
 * Priorité au champ officiel demande.montant_devis ou formulaire_data.montant_devis.
 */
export const getDevisAmount = (demande: any): number => {
    if (!demande) return 0;
    const formData = demande.formulaire_data || {};
    const val = Number(demande.montant_devis)
             || Number(formData.montant_devis)
             || Number(formData.montant_devis_base)
             || Number(formData.devis_total_base)
             || Number(formData.mensuel_base)
             || Number(formData.total)
             || Number(formData.montant)
             || Number(demande.prix)
             || 0;

    if (val > 0) return Math.max(0, val);

    // Fallback: compute dynamically using calculateTotalPrice (which includes options like produits +90, torchons +40, etc.)
    const calc = calculateTotalPrice(formData);
    if (typeof calc === 'number' && calc > 0) {
        return calc;
    }

    return 0;
};

export const getContractBaselinePassages = (demande: any): number => {
    if (!demande) return 8;
    const formData = demande.formulaire_data || {};

    // 1. Explicit baseline fields saved in form or demande
    if (Number(formData.nb_passages_base) > 0) return Number(formData.nb_passages_base);
    if (Number(formData.nb_passages_devis) > 0) return Number(formData.nb_passages_devis);
    if (Number(formData.passages_base) > 0) return Number(formData.passages_base);
    if (Number(formData.passages_devis) > 0) return Number(formData.passages_devis);

    // 2. Derive from active days selected in the planning / form (extractJoursPassage)
    let days: string[] = [];
    const detail = (formData as any)?.jours_intervention_detail;
    if (Array.isArray(detail) && detail.length > 0) {
        days = extractJoursPassage(detail);
    }
    if (days.length === 0) {
        days = extractJoursPassage(formData.jours_intervention || demande.planning?.jours_intervention);
    }
    if (days.length === 0) {
        days = extractJoursPassage(formData.jours_passage || demande.jours_passage);
    }
    if (days.length === 0 && Array.isArray(demande.planning?.semaines)) {
        const dayNames = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
        const found = new Set<string>();
        demande.planning.semaines.forEach((w: any) => {
            if (w.jours && typeof w.jours === 'object') {
                Object.keys(w.jours).forEach((k: string) => {
                    if (w.jours[k]?.selected && dayNames.includes(k.toLowerCase())) {
                        found.add(k.toLowerCase());
                    }
                });
            }
        });
        if (found.size > 0) days = Array.from(found);
    }
    const freqStr = String(
        formData.frequence ||
        formData.frequency_label ||
        (formData as any).subFrequency ||
        demande.frequency_label ||
        demande.frequency ||
        ''
    ).toLowerCase().trim();

    // 2. Monthly frequency check (prioritized to prevent days.length * 4 from treating monthly as weekly)
    if (isMonthlyFrequency(freqStr)) {
        return getMonthlyFrequencyCount(freqStr);
    }

    // 3. Oneshot / Ponctuel / Une fois check
    if (
        freqStr.includes('une fois') ||
        freqStr.includes('oneshot') ||
        freqStr.includes('ponctuel') ||
        demande.frequency === 'oneshot' ||
        demande.type_demande === 'ponctuel' ||
        demande.type_demande === 'oneshot'
    ) {
        return 1;
    }

    if (days.length > 0) {
        return days.length * 4;
    }

    // 4. Robust string parsing of frequency (handles "2 fois / semaine", "2 fois par semaine", "2/sem", etc.)
    const weekMatch = freqStr.match(/(\d+)\s*(?:fois|j|x)?\s*(?:\/|par)?\s*(?:semaine|sem|week)/i) ||
                      (!freqStr.includes('mois') && freqStr.match(/(\d+)\s*(?:fois|_fois|\/sem)/i));
    if (weekMatch && weekMatch[1]) {
        const perWeek = Number(weekMatch[1]);
        if (perWeek >= 1 && perWeek <= 7) {
            return perWeek * 4;
        }
    }

    const monthMatch = freqStr.match(/(\d+)\s*(?:fois|j|x)?\s*(?:\/|par)?\s*(?:mois|month)/i);
    if (monthMatch && monthMatch[1]) {
        const perMonth = Number(monthMatch[1]);
        if (perMonth >= 1 && perMonth <= 31) {
            return perMonth;
        }
    }

    // 5. Derive from devis total & single passage price if available
    const devisTotal = getDevisAmount(demande);
    const pu = Number(formData.prix_unitaire);
    if (devisTotal > 0 && pu > 0) {
        const calculatedPassages = Math.round(devisTotal / pu);
        if (calculatedPassages >= 1 && calculatedPassages <= 31) {
            return calculatedPassages;
        }
    }

    // 6. Soft fallback checks
    if (freqStr.includes('7')) return 28;
    if (freqStr.includes('6')) return 24;
    if (freqStr.includes('5')) return 20;
    if (freqStr.includes('4')) return 16;
    if (freqStr.includes('3')) return 12;
    if (freqStr.includes('2')) return 8;
    if (freqStr.includes('1')) return 4;

    return 8;
};

export const calculateInvoiceFromDevis = (
    demande: any,
    monthPassages?: number,
    interventionsRecup?: number,
    remiseDhOverride?: number,
    tvaPctOverride?: number,
    monthIndex?: number
): DevisInvoiceResult => {
    if (!demande) {
        return { devisTotal: 0, passagesBase: 0, prixUnitaireDevis: 0, passagesFacturables: 0, montantBrut: 0, remiseDh: 0, montantHT: 0, tvaPct: 0, tvaAmount: 0, totalTTC: 0 };
    }

    const formData = demande.formulaire_data || {};
    const discountInfo = getDevisDiscountDetails(demande, monthIndex);

    // ── 1. Montant de base unitaire BRUT (sans taxe et sans réduction) ──
    const prixUnitaireBrut = discountInfo.prixUnitaireBrut > 0
        ? discountInfo.prixUnitaireBrut
        : calculateSinglePassagePrice(demande);

    // ── 2. Passages de base et passages facturables ce mois ──
    const passagesBase = discountInfo.passagesBase > 0 ? discountInfo.passagesBase : getContractBaselinePassages(demande);
    const passagesMois = monthPassages ?? passagesBase;
    const recup = Math.max(0, interventionsRecup ?? 0);
    const passagesFacturables = Math.max(0, passagesMois - recup);

    // ── 3. Montant brut HT ce mois (PU Brut sans taxe ni réduction × passages facturables) ──
    const montantBrut = Math.round(prixUnitaireBrut * passagesFacturables);

    // ── 4. Remise — 10% automatique pour Mois 1 (monthIndex === 0 ou undefined), manuelle / optionnelle sinon ──
    let remiseCalculated = 0;
    if (remiseDhOverride !== undefined && remiseDhOverride > 0) {
        remiseCalculated = remiseDhOverride;
    } else if (discountInfo.reductionPct > 0) {
        remiseCalculated = Math.round((montantBrut * discountInfo.reductionPct) / 100);
    }

    // ── 5. Total HT ──
    const montantHT = Math.max(0, montantBrut - remiseCalculated);

    // ── 6. TVA ──
    const tvaPct = tvaPctOverride ?? (Number(formData.tva) || 0);
    const tvaAmount = Math.round((montantHT * tvaPct) / 100);
    const totalTTC = montantHT + tvaAmount;

    return {
        devisTotal: discountInfo.devisTotal,
        passagesBase,
        prixUnitaireDevis: prixUnitaireBrut,
        passagesFacturables,
        montantBrut,
        remiseDh: remiseCalculated,
        montantHT,
        tvaPct,
        tvaAmount,
        totalTTC
    };
};

/**
 * Retourne le montant de référence du DEVIS (baseline 30j/29j / contrat fixe).
 * Utilisé pour la génération du devis PDF et l'affichage des devis.
 */
export const getDevisBasedMonthlyAmount = (demande: any): number => {
    if (!demande) return 0;
    const baselineDevis = getDevisAmount(demande);
    if (baselineDevis > 0) return baselineDevis;

    const result = calculateInvoiceFromDevis(demande);
    return result.devisTotal || Number(demande.prix) || 0;
};

/**
 * Retourne le montant de la FACTURE (calculé au prorata des passages du mois).
 * Utilisé pour la facturation, les widgets financiers et l'affichage des factures.
 */
export const getInvoiceMonthlyAmount = (demande: any, monthPassages?: number, monthIndex?: number): number => {
    if (!demande) return 0;
    if (monthPassages !== undefined) {
        const result = calculateInvoiceFromDevis(demande, monthPassages, 0, undefined, undefined, monthIndex);
        return result.totalTTC;
    }
    const formData = demande.formulaire_data || {};
    const validatedInvoice = Number(demande.montant_facture) || Number(formData.montant_facture);
    if (validatedInvoice > 0) return validatedInvoice;

    const result = calculateInvoiceFromDevis(demande, undefined, 0, undefined, undefined, monthIndex);
    return result.totalTTC;
};

export const parseDateRobust = (val: any): Date | null => {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val === 'number') {
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
    }
    if (typeof val === 'string') {
        const s = val.trim();
        if (!s) return null;

        // Check French format DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
        const frMatch = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
        if (frMatch) {
            const day = parseInt(frMatch[1], 10);
            const month = parseInt(frMatch[2], 10) - 1;
            const year = parseInt(frMatch[3], 10);
            const d = new Date(year, month, day, 0, 0, 0, 0);
            return isNaN(d.getTime()) ? null : d;
        }

        // ISO format YYYY-MM-DD or YYYY.MM.DD
        const isoMatch = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
        if (isoMatch) {
            const year = parseInt(isoMatch[1], 10);
            const month = parseInt(isoMatch[2], 10) - 1;
            const day = parseInt(isoMatch[3], 10);
            const d = new Date(year, month, day, 0, 0, 0, 0);
            return isNaN(d.getTime()) ? null : d;
        }

        const d = new Date(s);
        return isNaN(d.getTime()) ? null : d;
    }
    return null;
};

export const extractJoursPassage = (raw: any): string[] => {
    const dayNames = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    if (!raw) return [];
    let items: any[] = [];
    if (Array.isArray(raw)) {
        items = raw;
    } else if (typeof raw === 'string') {
        const s = raw.trim();
        if (s.startsWith('[') && s.endsWith(']')) {
            try {
                const parsed = JSON.parse(s);
                if (Array.isArray(parsed)) items = parsed;
                else items = [s];
            } catch (e) {
                items = s.split(/[+,/;]|\s+et\s+/i);
            }
        } else {
            items = s.split(/[+,/;]|\s+et\s+/i);
        }
    }
    return items
        .map(item => typeof item === 'string' ? item.toLowerCase() : String(item?.jour || item?.label || item?.name || item || '').toLowerCase())
        .map(str => str.replace(/["'\[\]]/g, '').trim())
        .filter(j => dayNames.includes(j));
};

/**
 * Calculates the exact real dynamic number of planned passages for a given subscription and month.
 * Automatically accounts for active days, calendar start date (e.g. mid-month start prorata),
 * and manual overrides / child demand cancellations / postponements on the planning calendar.
 */
export const getDynamicMonthPassagesCount = (demande: any, allDemandes: any[] = [], targetMonthDate?: Date | string): number => {
    if (!demande) return 0;

    const startStr = getDemandeStartDate(demande);
    const parsedStart = parseDateRobust(startStr);

    let targetDateObj: Date;
    const parsedTarget = parseDateRobust(targetMonthDate);
    if (parsedTarget) {
        targetDateObj = parsedTarget;
    } else {
        targetDateObj = new Date();
    }

    const y = targetDateObj.getFullYear();
    const m = targetDateObj.getMonth();
    const mPrefix = `${y}-${String(m + 1).padStart(2, '0')}`;

    const firstOfMonth = new Date(y, m, 1, 0, 0, 0, 0);
    const lastOfMonth = new Date(y, m + 1, 0, 23, 59, 59, 999);

    const dayNames = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    const dayMap: Record<string, number> = {
        dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6
    };

    let days: string[] = [];
    const detail = (demande.formulaire_data as any)?.jours_intervention_detail;
    if (Array.isArray(detail) && detail.length > 0) {
        days = detail.map((item: any) => typeof item === 'string' ? item.toLowerCase() : item?.jour?.toLowerCase()).filter((j: string) => dayNames.includes(j));
    }
    if (days.length === 0) {
        const rawJours = (demande.formulaire_data as any)?.jours_intervention || demande.planning?.jours_intervention || [];
        days = extractJoursPassage(rawJours);
    }
    if (days.length === 0) {
        const rawJoursPassage = (demande.formulaire_data as any)?.jours_passage || demande.jours_passage;
        days = extractJoursPassage(rawJoursPassage);
    }
    if (days.length === 0 && Array.isArray(demande.planning?.semaines)) {
        const found = new Set<string>();
        demande.planning.semaines.forEach((w: any) => {
            if (w.jours && typeof w.jours === 'object') {
                Object.keys(w.jours).forEach((k: string) => {
                    if (w.jours[k]?.selected && dayNames.includes(k.toLowerCase())) {
                        found.add(k.toLowerCase());
                    }
                });
            }
        });
        if (found.size > 0) days = Array.from(found);
    }
    if (days.length === 0) {
        const freqStr = (demande.frequency_label || (demande.formulaire_data as any)?.frequence || '').toLowerCase();
        if (freqStr.includes('2')) days = ['lundi', 'jeudi'];
        else if (freqStr.includes('1')) days = ['samedi'];
        else if (freqStr.includes('4')) days = ['lundi', 'mardi', 'mercredi', 'jeudi'];
        else if (freqStr.includes('5')) days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
        else days = ['lundi', 'mercredi', 'vendredi'];
    }

    const selectedDows = days.map(d => dayMap[d.toLowerCase()]).filter(v => v !== undefined);
    if (selectedDows.length === 0) return getContractBaselinePassages(demande);

    let start = firstOfMonth;
    if (parsedStart) {
        const startNormalized = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 0, 0, 0, 0);
        if (startNormalized > lastOfMonth) {
            // Subscription has not started yet in target month
            return 0;
        }
        if (startNormalized >= firstOfMonth && startNormalized <= lastOfMonth) {
            start = startNormalized;
        }
    } else {
        // No explicit start date: if target month is current month, use today as
        // the effective start — we can't count passages that are already in the past.
        const today = new Date();
        const todayNorm = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
        if (todayNorm >= firstOfMonth && todayNorm <= lastOfMonth) {
            start = todayNorm;
        }
    }

    let end = lastOfMonth;
    const isResilie = (demande.statut || '').toLowerCase() === 'resilie';
    if (isResilie) {
        const endStr = (demande.formulaire_data as any)?.date_fin || demande.planning?.date_fin;
        const parsedEnd = parseDateRobust(endStr);
        if (parsedEnd) {
            const endNormalized = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 23, 59, 59, 999);
            if (endNormalized < firstOfMonth) return 0;
            if (endNormalized >= firstOfMonth && endNormalized < lastOfMonth) {
                end = endNormalized;
            }
        }
    }

    const freqRaw = String(demande.frequency_label || (demande.formulaire_data as any)?.frequence || (demande.formulaire_data as any)?.frequency_label || demande.frequency || '').toLowerCase();
    const isMonthly = isMonthlyFrequency(freqRaw);
    const monthlyCount = getMonthlyFrequencyCount(freqRaw);

    const passageDatesSet = new Set<string>();
    if (isMonthly) {
        if (monthlyCount === 1) {
            // 1 fois par mois : strictement 1 passage au maximum dans le mois
            for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
                if (selectedDows.includes(cur.getDay())) {
                    const isoKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                    passageDatesSet.add(isoKey);
                    break;
                }
            }
        } else {
            // 2 fois par mois (Tous les 15 jours) : passages espacés de 14 jours (max 2 dans le mois)
            let lastPassageDate: Date | null = null;
            for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
                if (selectedDows.includes(cur.getDay())) {
                    if (!lastPassageDate || (cur.getTime() - lastPassageDate.getTime()) >= (13 * 24 * 3600 * 1000)) {
                        const isoKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                        passageDatesSet.add(isoKey);
                        lastPassageDate = new Date(cur);
                        if (passageDatesSet.size >= 2) break;
                    }
                }
            }
        }
    } else {
        for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
            if (selectedDows.includes(cur.getDay())) {
                const isoKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                passageDatesSet.add(isoKey);
            }
        }
    }

    const dateOverrides = (demande.formulaire_data as any)?.date_overrides || {};
    Object.entries(dateOverrides).forEach(([k, ov]: [string, any]) => {
        if (k.startsWith(mPrefix)) {
            const st = (ov?.statut || '').toLowerCase();
            const isExcluded = ov?.excluded || ['annule', 'annulee', 'reporte', 'reportee', 'retirer'].includes(st);
            if (isExcluded) {
                passageDatesSet.delete(k);
            } else if (ov?.heure && !isExcluded) {
                passageDatesSet.add(k);
            }
        }
    });

    const children = allDemandes.filter(c => Number(c.parent_demande) === Number(demande.id));
    children.forEach((cd: any) => {
        if (cd.date_intervention) {
            const dIso = cd.date_intervention.includes('T') ? cd.date_intervention.split('T')[0] : cd.date_intervention.slice(0, 10);
            if (dIso.startsWith(mPrefix)) {
                const st = (cd.statut || '').toLowerCase();
                if (['annule', 'annulee', 'reporte', 'reportee', 'retirer'].includes(st)) {
                    passageDatesSet.delete(dIso);
                }
            }
        }
    });

    return passageDatesSet.size;
};

/**
 * Computes Statut Mois Prochain (Mois à venir) dynamically based on current day of month and billing status:
 * 
 * Rules (from subscription_memory.md & UI specs):
 * - If explicitOverride is 'Stand-by' or 'Résilié', honor explicit manual state.
 * - If statutFacturation is 'Payé' (or explicitOverride === 'Actif'), return 'Actif'.
 * - Day 1 to 14 (< 15): Before 15th invoice generation -> 'Non défini' (unless explicitOverride is 'Actif' / 'Stand-by' / 'Résilié').
 * - Day 15 to 17 (15..17): Invoice generated on the 15th -> 'Facture envoyée'
 * - Day 18 to 22 (18..22): 1st reminder -> '1er rappel'
 * - Day 23 to 26 (23..26): 2nd reminder -> '2e rappel'
 * - Day 27 onwards (>= 27): Cutoff date -> 'Suspendu'
 */
export const getStatutMoisProchainCalculated = (
    dayOfMonth: number = new Date().getDate(),
    statutFacturation?: string,
    explicitOverride?: string
): string => {
    if (explicitOverride === 'Stand-by' || explicitOverride === 'Résilié' || explicitOverride === 'Suspendu') {
        return explicitOverride;
    }

    const isPaid = statutFacturation === 'Payé' || ['paye', 'payee', 'integral'].includes((statutFacturation || '').toLowerCase());
    if (isPaid) {
        return 'Actif';
    }
    // Clean up stale 'Actif' override when billing status is not paid
    let effectiveOverride = explicitOverride;
    if (effectiveOverride === 'Actif') {
        effectiveOverride = undefined;
    }

    if (dayOfMonth < 15) {
        if (effectiveOverride && !['Suspendu', 'En attente', 'Actif', 'Non défini'].includes(effectiveOverride)) {
            return effectiveOverride;
        }
        return 'Non défini';
    }

    if (dayOfMonth >= 15 && dayOfMonth <= 17) {
        if (effectiveOverride && ['Facture envoyée'].includes(effectiveOverride)) {
            return effectiveOverride;
        }
        return 'Facture envoyée';
    }

    if (dayOfMonth >= 18 && dayOfMonth <= 22) {
        if (effectiveOverride && ['1er rappel'].includes(effectiveOverride)) {
            return effectiveOverride;
        }
        return '1er rappel';
    }

    if (dayOfMonth >= 23 && dayOfMonth <= 26) {
        if (effectiveOverride && ['2e rappel'].includes(effectiveOverride)) {
            return effectiveOverride;
        }
        return '2e rappel';
    }

    if (dayOfMonth >= 27) {
        if (effectiveOverride && ['Suspendu'].includes(effectiveOverride)) {
            return effectiveOverride;
        }
        return 'Suspendu';
    }

    return 'Non défini';
};

export interface NextInterventionResult {
    date: string;
    formattedDay: string;
    formattedFullDay: string;
    housekeeper: string;
    childDemande?: any;
}

export const formatShortDayMonth = (dateStr?: string | null): string => {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
        if (isNaN(d.getTime())) return '—';
        const dayName = d.toLocaleDateString('fr-FR', { weekday: 'short' });
        const day = d.getDate();
        const month = d.toLocaleDateString('fr-FR', { month: 'short' });
        const capDay = dayName.charAt(0).toUpperCase() + dayName.slice(1, 3);
        return `${capDay}, ${day} ${month}`;
    } catch {
        return '—';
    }
};

export const formatFullDayMonth = (dateStr?: string | null): string => {
    if (!dateStr) return '—';
    try {
        const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
        if (isNaN(d.getTime())) return '—';
        const dayName = d.toLocaleDateString('fr-FR', { weekday: 'long' });
        const day = d.getDate();
        const month = d.toLocaleDateString('fr-FR', { month: 'long' });
        const capDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
        return `${capDay} ${day} ${month}`;
    } catch {
        return '—';
    }
};

export const getNextIntervention = (
    demande: any,
    allDemandes: any[] = [],
    referenceDate: Date = new Date()
): NextInterventionResult => {
    const todayIso = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}-${String(referenceDate.getDate()).padStart(2, '0')}`;
    
    if (!demande) {
        return {
            date: '',
            formattedDay: '—',
            formattedFullDay: '—',
            housekeeper: 'Non affecté'
        };
    }

    const dAny = demande as any;
    const isCompletedStatut = (st?: string) => {
        if (!st) return false;
        const lower = st.toLowerCase().trim();
        return ['termine', 'terminee', 'pres_terminee', 'pres. terminée'].includes(lower);
    };
    const isCancelledStatut = (st?: string) => {
        if (!st) return false;
        const lower = st.toLowerCase().trim();
        return ['annule', 'annulee', 'annulée', 'retirer', 'facturation_annulee'].includes(lower);
    };
    const isReportedStatut = (st?: string, cao?: string) => {
        if (cao === 'reporte') return true;
        if (!st) return false;
        const lower = st.toLowerCase().trim();
        return ['reporte', 'reportee', 'reportée'].includes(lower);
    };

    // 1. Get child interventions
    const children = allDemandes.filter(c => Number(c.parent_demande) === Number(demande.id));
    const childMap: Record<string, any> = {};
    children.forEach(c => {
        if (c.date_intervention) {
            const dIso = c.date_intervention.includes('T') ? c.date_intervention.split('T')[0] : c.date_intervention.slice(0, 10);
            childMap[dIso] = c;
        }
    });

    const parentStartDate = getDemandeStartDate(demande);
    if (parentStartDate && !childMap[parentStartDate]) {
        childMap[parentStartDate] = demande;
    }

    const dateOverrides = (demande.formulaire_data as any)?.date_overrides || {};

    // 2. Extract recurrence days
    let jours: string[] = extractJoursPassage(
        dAny.jours_intervention_detail ||
        dAny.jours_intervention ||
        demande.planning?.jours_intervention ||
        (demande.formulaire_data as any)?.jours_intervention ||
        (demande.formulaire_data as any)?.jours_passage ||
        dAny.jours_passage
    );

    if (jours.length === 0) {
        const freqStr = demande.frequency_label || (demande.formulaire_data as any)?.frequence || (demande.formulaire_data as any)?.subFrequency || '';
        if (freqStr.includes('3') || freqStr.includes('3fois')) {
            jours = ['lundi', 'mercredi', 'vendredi'];
        } else if (freqStr.includes('2') || freqStr.includes('2fois')) {
            jours = ['mardi', 'jeudi'];
        } else if (freqStr.includes('4') || freqStr.includes('4fois')) {
            jours = ['lundi', 'mardi', 'mercredi', 'jeudi'];
        } else if (freqStr.includes('5') || freqStr.includes('5fois')) {
            jours = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi'];
        } else if (freqStr.includes('1') || freqStr.includes('1fois')) {
            jours = ['samedi'];
        }
    }

    const dayMap: Record<string, number> = {
        dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6
    };
    const selectedDows = jours.map(j => dayMap[j.toLowerCase()]).filter(v => v !== undefined);

    const dateDebutStr = getDemandeStartDate(demande) || todayIso;
    const parsedStart = parseDateRobust(dateDebutStr) || new Date();
    const startDate = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate(), 0, 0, 0, 0);

    const dateFinStr = demande.planning?.date_fin || (demande.formulaire_data as any)?.date_fin || dAny.date_fin;
    let endDate: Date;
    if (dateFinStr) {
        const parsedEnd = parseDateRobust(dateFinStr);
        endDate = parsedEnd ? new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate(), 23, 59, 59, 999) : new Date(startDate.getFullYear() + 1, startDate.getMonth(), 0);
    } else {
        const nbMois = Number((demande.formulaire_data as any)?.nb_mois || (demande.formulaire_data as any)?.duree_mois || 12);
        endDate = new Date(startDate.getFullYear(), startDate.getMonth() + nbMois, 0, 23, 59, 59);
    }

    // 3. Collect all candidate dates starting from startDate up to endDate
    const candidateSet = new Set<string>();
    for (let cur = new Date(startDate); cur <= endDate; cur.setDate(cur.getDate() + 1)) {
        if (selectedDows.includes(cur.getDay())) {
            const isoKey = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
            candidateSet.add(isoKey);
        }
    }

    // Add extra child intervention dates
    Object.keys(childMap).forEach(dIso => candidateSet.add(dIso));
    // Add date overrides
    Object.keys(dateOverrides).forEach(dIso => {
        if (dateOverrides[dIso]?.heure && !dateOverrides[dIso]?.excluded) {
            candidateSet.add(dIso);
        }
    });

    const sortedDates = Array.from(candidateSet).sort();

    // Default housekeeper
    const defaultHousekeeper = demande.assigned_to_operations_name ||
        dAny.profil_affecte_name ||
        dAny.intervenant_name ||
        dAny.intervenante ||
        demande.profils_envoyes?.[0]?.full_name ||
        'Non affecté';

    for (const dIso of sortedDates) {
        const child = childMap[dIso];
        const ov = dateOverrides[dIso];

        // Check if date is completed
        const isChildCompleted = child && isCompletedStatut(child.statut);
        const isOvCompleted = ov?.statut === 'termine';
        if (isChildCompleted || isOvCompleted) {
            continue; // Completed -> skip to next
        }

        // Check if date is cancelled or excluded or reported away
        const isChildCancelled = child && (isCancelledStatut(child.statut) || isReportedStatut(child.statut, child.cao));
        const isOvCancelled = ov && (ov.excluded || isCancelledStatut(ov.statut) || isReportedStatut(ov.statut));
        if (isChildCancelled || isOvCancelled) {
            continue; // Cancelled / excluded -> skip
        }

        // Must be on or after reference today
        if (dIso >= todayIso) {
            const hk = child
                ? (child.assigned_to_operations_name || (child as any).profil_affecte_name || (child as any).intervenant_name || (child as any).intervenante || (child.profils_envoyes?.[0]?.full_name) || defaultHousekeeper)
                : defaultHousekeeper;

            return {
                date: dIso,
                formattedDay: formatShortDayMonth(dIso),
                formattedFullDay: formatFullDayMonth(dIso),
                housekeeper: hk,
                childDemande: child
            };
        }
    }

    return {
        date: dateDebutStr,
        formattedDay: formatShortDayMonth(dateDebutStr),
        formattedFullDay: formatFullDayMonth(dateDebutStr),
        housekeeper: defaultHousekeeper
    };
};

export interface SubscriptionProrataInfo {
    isProrata: boolean;
    startMonthName: string;
    startMonthCount: number;
    startMonthTotal: number | null;
    recurringMonthName: string | null;
    recurringMonthCount: number | null;
    recurringMonthlyTotal: number | null;
}

const hasSkippedWeekdaysInMonth = (startIso: string, weekdays: number[], year: number, month1Based: number): boolean => {
    if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso) || !weekdays.length) return false;
    const [sy, sm, sd] = startIso.split('-').map(Number);
    if (sy !== year || sm !== month1Based || sd <= 1) return false;
    for (let day = 1; day < sd; day++) {
        const jsDay = new Date(Date.UTC(year, month1Based - 1, day)).getUTCDay();
        if (weekdays.includes(jsDay)) return true;
    }
    return false;
};

/**
 * Distingue le montant prorata du mois de démarrage du montant mensuel récurrent
 * pour les abonnements (source : `formulaire_data.server_pricing_v6` ou `quote_v6`).
 */
export const getSubscriptionProrataInfo = (demande: any): SubscriptionProrataInfo | null => {
    if (!demande) return null;
    const fd = (demande.formulaire_data || {}) as any;
    const quote = fd.server_pricing_v6 || fd.quote_v6 || null;
    if (!quote || typeof quote !== 'object') return null;
    if (quote.mode !== 'subscription' && demande.frequency !== 'abonnement') return null;

    const months: any[] = Array.isArray(quote.months) ? quote.months : [];
    const primaryOffset = quote.primary_month_offset;
    const primaryMonth =
        months.find((m) => m && m.offset === primaryOffset) ||
        months.find((m) => m && Number(m.count || 0) > 0) ||
        null;

    if (!primaryMonth && !quote.start_month_name) return null;

    const startMonthName = String(quote.start_month_name || primaryMonth?.name || '');
    const startMonthCount = Number(
        quote.start_month_count !== undefined && quote.start_month_count !== null
            ? quote.start_month_count
            : (primaryMonth?.count || 0)
    );
    const startMonthTotal =
        quote.total !== undefined && quote.total !== null
            ? Number(quote.total)
            : (primaryMonth?.total !== undefined && primaryMonth?.total !== null ? Number(primaryMonth.total) : null);

    let recurringMonthlyTotal: number | null =
        quote.recurring_monthly_total !== undefined && quote.recurring_monthly_total !== null
            ? Number(quote.recurring_monthly_total)
            : null;
    let recurringMonthName: string | null = quote.recurring_month_name ? String(quote.recurring_month_name) : null;
    let recurringMonthCount: number | null =
        quote.recurring_month_count !== undefined && quote.recurring_month_count !== null
            ? Number(quote.recurring_month_count)
            : null;

    if (recurringMonthlyTotal === null && primaryMonth && primaryMonth.offset === 0 && months.length > 1) {
        const nextM = months[1];
        if (nextM && Number(nextM.count || 0) > 0 && nextM.total !== undefined && nextM.total !== null) {
            recurringMonthlyTotal = Number(nextM.total);
            recurringMonthName = nextM.name ? String(nextM.name) : null;
            recurringMonthCount = Number(nextM.count);
        }
    }

    let isProrata = false;
    if (typeof quote.is_start_month_prorata === 'boolean') {
        isProrata = quote.is_start_month_prorata;
    } else {
        const startIso = String(quote.date || fd.start_date || demande.date_intervention || '').slice(0, 10);
        const weekdays: number[] = Array.isArray(quote.weekdays || fd.weekdays)
            ? (quote.weekdays || fd.weekdays).map((w: any) => Number(w)).filter((n: number) => !Number.isNaN(n))
            : [];
        const firstPrimaryDate = Array.isArray(primaryMonth?.dates) && primaryMonth.dates.length > 0
            ? String(primaryMonth.dates[0]).slice(0, 10)
            : '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(firstPrimaryDate) && weekdays.length > 0) {
            const [py, pm] = firstPrimaryDate.split('-').map(Number);
            isProrata = hasSkippedWeekdaysInMonth(startIso, weekdays, py, pm);
        } else if (
            primaryMonth &&
            recurringMonthCount !== null &&
            startMonthCount > 0 &&
            startMonthCount < recurringMonthCount
        ) {
            const startDay = /^\d{4}-\d{2}-\d{2}$/.test(startIso) ? Number(startIso.slice(8, 10)) : 99;
            isProrata = startDay > 7 || startMonthCount <= Math.max(1, recurringMonthCount - 2);
        }
    }

    return {
        isProrata,
        startMonthName,
        startMonthCount,
        startMonthTotal,
        recurringMonthName,
        recurringMonthCount,
        recurringMonthlyTotal,
    };
};


