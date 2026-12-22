import { useMemo } from 'react';
import { calculateTotalPrice, PricingInput } from '../utils/pricing';

export function usePriceCalculator(formData: any, selectedService: string) {
    const calculatedPrice = useMemo(() => {
        if (!selectedService) return '';

        const input: PricingInput = {
            service: selectedService,
            duree: formData.duree,
            nb_intervenants: formData.nb_intervenants,
            frequence: formData.frequence,
            produits: formData.produits,
            torchons: formData.torchons,
            ville: formData.ville,
            date: formData.date_reservation || formData.date,
            date_reservation: formData.date_reservation,
            date_demarrage: formData.date_reservation || formData.date_demarrage || formData.date_debut || formData.date,
            date_debut: formData.date_reservation || formData.date_demarrage || formData.date_debut || formData.date,
            jours_passage: formData.jours_passage || formData.jours_intervention,
            jours_intervention: formData.jours_intervention || formData.jours_passage,
            jours_intervention_detail: formData.jours_intervention_detail,
            tarif_horaire: formData.tarif_horaire || formData.tarif_base,
            tarif_base: formData.tarif_horaire || formData.tarif_base,
            rate: formData.rate || formData.tarif_horaire,
            scheduling_type: formData.scheduling_type,
            heure: formData.heure,
            preference_horaire: formData.preference_horaire,
            surface: formData.surface,
            formula: formData.formula,
            size_tier: formData.size_tier || formData.sizeTier,
            conso: formData.conso,
            linen_sets: formData.linen_sets || formData.linenSets,
            zone_eloignee: formData.zone_eloignee || formData.is_far_zone,
            is_far_zone: formData.zone_eloignee || formData.is_far_zone,
            reassort_type: formData.reassort_type,
            video_apres: formData.video_apres,
            materiel_fourni: formData.materiel_fourni,
            service_linge: formData.service_linge,
            taux_reduction: formData.taux_reduction !== undefined ? formData.taux_reduction : formData.reduction_pourcentage,
            grand_enabled: Boolean(formData.grand_enabled),
            grand_people: formData.grand_people,
            grand_hours: formData.grand_hours,
            grand_months: formData.grand_months,
            transport_total: formData.transport_total,
            price_excludes_travel: Boolean(formData.price_excludes_travel),
            tax_mode: formData.tax_mode
        };

        const result = calculateTotalPrice(input);
        return result === 'Sur devis' ? 'Sur devis' : result.toString();
    }, [
        selectedService,
        formData.duree,
        formData.nb_intervenants,
        formData.frequence,
        formData.produits,
        formData.torchons,
        formData.ville,
        formData.date,
        formData.date_reservation,
        formData.date_demarrage,
        formData.date_debut,
        formData.jours_passage,
        formData.jours_intervention,
        formData.jours_intervention_detail,
        formData.tarif_horaire,
        formData.tarif_base,
        formData.rate,
        formData.scheduling_type,
        formData.heure,
        formData.preference_horaire,
        formData.surface,
        formData.formula,
        formData.size_tier,
        formData.sizeTier,
        formData.conso,
        formData.linen_sets,
        formData.linenSets,
        formData.zone_eloignee,
        formData.is_far_zone,
        formData.reassort_type,
        formData.video_apres,
        formData.materiel_fourni,
        formData.service_linge,
        formData.taux_reduction,
        formData.reduction_pourcentage,
        formData.grand_enabled,
        formData.grand_people,
        formData.grand_hours,
        formData.grand_months,
        formData.transport_total,
        formData.price_excludes_travel,
        formData.tax_mode
    ]);

    return calculatedPrice;
}
