import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Users,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  KeyRound,
  UserCheck,
  MapPin,
  Shirt,
  FileText,
  Sparkles,
  RefreshCw,
  ArrowRight,
  ChevronRight,
  ChevronLeft,
  Info,
  X,
  Phone,
  AlertTriangle,
  Calendar,
  Edit3,
  Power,
  ShieldAlert,
  Lock,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  getBiens,
  getBien,
  createBien,
  updateBien,
  activerBien,
  desactiverBien,
  getBienStats,
  previewBienCode,
  connecterBienIcal,
  syncBienIcal,
  retirerBienIcal,
  getCommandesAirbnb,
  getCurrentAirbnbConfig,
  annulerBasculeMensuelle,
  extractResults,
  resolveAirbnbMediaUrl,
} from '../../api/airbnb';
import { getClients, getClient, createClient, updateClient } from '../../api/client';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type {
  Bien,
  AirbnbStats,
  CommandeAirbnb,
  AirbnbConfig,
  TypologieBien,
  AccesType,
} from '../../types/airbnb';
import type { Client } from '../../types';
import { AirbnbPhotoUploader } from '../../components/airbnb/AirbnbPhotoUploader';
import './AirbnbCore.css';
import './ClientsBiens.css';

type Subtab = 'listing' | 'clients' | 'client' | 'bien' | 'wizard';

const TYPOLOGY_LABELS: Record<TypologieBien, string> = {
  studio: 'Studio',
  '1ch': '1 chambre',
  '2ch': '2 chambres',
  '3ch': '3 chambres',
  '4ch': '4 chambres',
  '5ch': '5 chambres',
  villa_riad: 'Villa / Riad',
};

const VILLES_DISPO = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir'];

const DEFAULT_ZONES_ELOIGNEES = [
  'bouskoura',
  'dar bouazza',
  'tamaris',
  'nouaceur',
  'mohammedia',
  'ain harrouda',
  'mediouna',
  'tit mellil',
  'sidi rahal',
];

const ACCES_LABELS: Record<AccesType, string> = {
  boite_cle: 'Boîte à clés',
  serrure_connectee: 'Serrure connectée',
  gardien: 'Gardien',
  physique: 'Remise en main propre',
};

const DEFAULT_SET_COMPOSITION: Record<string, number> = {
  housses_couette: 1,
  draps_plats: 1,
  taies: 2,
  grandes_serviettes: 2,
  petites_serviettes: 2,
};

const DEFAULT_PHOTOS_ATTENDUES = ['Salon', 'Cuisine', 'Salle de bain', 'Chambre principale'];

function getClientDisplayName(c?: Client | null): string {
  if (!c) return 'Client';
  return (
    c.display_name ||
    c.full_name ||
    c.entity_name ||
    `${c.first_name || ''} ${c.last_name || ''}`.trim() ||
    `Client #${c.id}`
  );
}

function getRoomDefaultsForTypology(typologie: TypologieBien): number {
  switch (typologie) {
    case 'studio':
      return 0;
    case '1ch':
      return 1;
    case '2ch':
      return 2;
    case '3ch':
      return 3;
    case '4ch':
      return 4;
    case '5ch':
      return 5;
    case 'villa_riad':
      return 4;
    default:
      return 1;
  }
}

function getConfigPriceForTypology(
  config: AirbnbConfig | null,
  typologie: TypologieBien
): number | undefined {
  if (!config) return undefined;
  const map: Record<TypologieBien, number | string> = {
    studio: config.prix_studio,
    '1ch': config.prix_1ch,
    '2ch': config.prix_2ch,
    '3ch': config.prix_3ch,
    '4ch': config.prix_4ch,
    '5ch': config.prix_5ch,
    villa_riad: config.prix_villa_riad,
  };
  const v = Number(map[typologie]);
  return Number.isFinite(v) && v > 0 ? v : undefined;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: string; error?: string; [k: string]: unknown } };
    message?: string;
  };
  const data = e?.response?.data;
  if (data?.detail && typeof data.detail === 'string') return data.detail;
  if (data?.error && typeof data.error === 'string') return data.error;
  if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    if (firstKey) {
      const val = data[firstKey];
      if (Array.isArray(val) && val.length > 0) return `${firstKey} : ${String(val[0])}`;
      if (typeof val === 'string') return `${firstKey} : ${val}`;
    }
  }
  return e?.message || fallback;
}

export default function ClientsBiensView() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);
  const role = (user?.role || '').toLowerCase();

  const canEditClientsBiens = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canActivateBien = ['admin', 'moderateur', 'responsable_commercial'].includes(role);
  const canDeactivateBien = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canCreateCommande = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canAnnulerBascule = ['admin', 'moderateur', 'responsable_commercial', 'responsable_facturation'].includes(role);

  const [activeSubtab, setActiveSubtab] = useState<Subtab>('listing');
  const [loading, setLoading] = useState(true);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [airbnbClients, setAirbnbClients] = useState<Client[]>([]);
  const [allCrmClients, setAllCrmClients] = useState<Client[]>([]);
  const [stats, setStats] = useState<AirbnbStats | null>(null);
  const [config, setConfig] = useState<AirbnbConfig | null>(null);

  // Selected 360 records
  const [selectedClientDetail, setSelectedClientDetail] = useState<Client | null>(null);
  const [selectedBienDetail, setSelectedBienDetail] = useState<Bien | null>(null);
  const [bienCommandes, setBienCommandes] = useState<CommandeAirbnb[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Catalogue Biens Filters
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [villeFilter, setVilleFilter] = useState<string>('all');
  const [typologyFilter, setTypologyFilter] = useState<string>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [activationFilter, setActivationFilter] = useState<string>('all');

  // Clients Filters
  const [clientSearch, setClientSearch] = useState('');
  const [clientTypeFilter, setClientTypeFilter] = useState<string>('all');
  const [clientStatutFilter, setClientStatutFilter] = useState<string>('all');

  // Lightbox & Action Loading
  const [activeLightboxImg, setActiveLightboxImg] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | number | null>(null);

  // iCal Modal state
  const [icalBien, setIcalBien] = useState<Bien | null>(null);
  const [icalInputUrl, setIcalInputUrl] = useState('');
  const [icalLastResult, setIcalLastResult] = useState<{
    events_found?: number;
    created_turnovers?: number;
    existing_turnovers?: number;
    error?: string;
  } | null>(null);
  const [icalBusy, setIcalBusy] = useState(false);

  // Annuler bascule modal
  const [basculeClient, setBasculeClient] = useState<Client | null>(null);
  const [basculeMotif, setBasculeMotif] = useState('');
  const [basculeSubmitting, setBasculeSubmitting] = useState(false);

  // Client Create / Edit Modal
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clFirstName, setClFirstName] = useState('');
  const [clLastName, setClLastName] = useState('');
  const [clEntityName, setClEntityName] = useState('');
  const [clPhone, setClPhone] = useState('');
  const [clWhatsapp, setClWhatsapp] = useState('');
  const [clEmail, setClEmail] = useState('');
  const [clAddress, setClAddress] = useState('');
  const [clCity, setClCity] = useState('Casablanca');
  const [clNeighborhood, setClNeighborhood] = useState('');
  const [clTrigramme, setClTrigramme] = useState('');
  const [clTypeAirbnb, setClTypeAirbnb] = useState<'conciergerie' | 'particulier' | 'agence' | 'autre'>('conciergerie');
  const [clModePaiement, setClModePaiement] = useState<'passage' | 'mensuel'>('passage');
  const [clStatutAirbnb, setClStatutAirbnb] = useState<'actif' | 'suspendu'>('actif');
  const [clDateDemarrage, setClDateDemarrage] = useState('');
  const [clContratSigne, setClContratSigne] = useState(false);
  const [clContratDate, setClContratDate] = useState('');
  const [clContratUrl, setClContratUrl] = useState('');
  const [clNotes, setClNotes] = useState('');
  const [clSaving, setClSaving] = useState(false);

  // Create / Edit Bien Wizard state
  const [editingBien, setEditingBien] = useState<Bien | null>(null);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [showAllCrmInSelect, setShowAllCrmInSelect] = useState(false);
  const [wizClientId, setWizClientId] = useState('');
  const [wizCodePreview, setWizCodePreview] = useState('');
  const [wizTrigrammePreview, setWizTrigrammePreview] = useState('');
  const [wizCodeLoading, setWizCodeLoading] = useState(false);
  const [wizNom, setWizNom] = useState('');
  const [wizVille, setWizVille] = useState('Casablanca');
  const [wizQuartier, setWizQuartier] = useState('');
  const [wizAdresse, setWizAdresse] = useState('');
  const [wizComplementAdresse, setWizComplementAdresse] = useState('');
  const [wizEtagePorte, setWizEtagePorte] = useState('');
  const [wizTypologie, setWizTypologie] = useState<TypologieBien>('2ch');
  const [wizChambres, setWizChambres] = useState<number>(2);
  const [wizSdb, setWizSdb] = useState<number>(1);
  const [wizCouchages, setWizCouchages] = useState<Array<{ type: string; quantite: number }>>([
    { type: 'Lit double', quantite: 1 },
  ]);
  const [newCouchageType, setNewCouchageType] = useState('');
  const [newCouchageQty, setNewCouchageQty] = useState<number>(1);
  const [wizAutresPieces, setWizAutresPieces] = useState('Salon, Cuisine');
  const [wizZoneEloignee, setWizZoneEloignee] = useState(false);
  const [wizAccesType, setWizAccesType] = useState<AccesType>('boite_cle');
  const [wizAccesDetail, setWizAccesDetail] = useState('');
  const [wizGardienNom, setWizGardienNom] = useState('');
  const [wizGardienHoraires, setWizGardienHoraires] = useState('');
  const [wizServices, setWizServices] = useState<{
    menage: boolean;
    linge: boolean;
    ramassage: boolean;
    reassort: boolean;
  }>({
    menage: true,
    linge: true,
    ramassage: true,
    reassort: true,
  });
  const [wizSetsRechange, setWizSetsRechange] = useState<number>(3);
  const [wizSetComposition, setWizSetComposition] = useState<Record<string, number>>({
    ...DEFAULT_SET_COMPOSITION,
  });
  const [wizConsignes, setWizConsignes] = useState<string[]>([]);
  const [newConsigneInput, setNewConsigneInput] = useState('');
  const [wizPhotosAttendues, setWizPhotosAttendues] = useState<string[]>([...DEFAULT_PHOTOS_ATTENDUES]);
  const [newPhotoAttendueInput, setNewPhotoAttendueInput] = useState('');
  const [wizPhotoPrincipale, setWizPhotoPrincipale] = useState('');
  const [wizPhotoAcces, setWizPhotoAcces] = useState('');
  const [wizIcalUrl, setWizIcalUrl] = useState('');
  const [wizSaving, setWizSaving] = useState(false);

  const remoteZonesList = useMemo(() => {
    if (config?.zones_eloignees_list && config.zones_eloignees_list.length > 0) {
      return config.zones_eloignees_list.map((z) => z.toLowerCase().trim());
    }
    return DEFAULT_ZONES_ELOIGNEES;
  }, [config]);

  const quartierMatchesRemoteZone = useMemo(() => {
    const q = wizQuartier.toLowerCase().trim();
    if (!q) return false;
    return remoteZonesList.some((z) => q.includes(z) || z.includes(q));
  }, [wizQuartier, remoteZonesList]);

  const isRabatSelected = wizVille === 'Rabat';

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [biensRes, airbnbClientsRes, allClientsRes, statsRes, cfgRes] = await Promise.all([
        getBiens({ page_size: 200 }),
        getClients({ is_airbnb: 1, page_size: 200 }),
        getClients({ page_size: 200 }),
        getBienStats().catch(() => null),
        getCurrentAirbnbConfig().catch(() => null),
      ]);

      const loadedBiens = extractResults<Bien>(biensRes.data);
      const abList = extractResults<Client>(airbnbClientsRes.data);
      const allList = extractResults<Client>(allClientsRes.data);

      setBiens(loadedBiens);
      setAllCrmClients(allList);
      if (statsRes?.data) setStats(statsRes.data);
      if (cfgRes?.data) setConfig(cfgRes.data);

      const idsSet = new Set<number>();
      abList.forEach((c) => idsSet.add(c.id));
      loadedBiens.forEach((b) => {
        if (b.client) idsSet.add(b.client);
      });
      allList.forEach((c) => {
        if (c.trigramme || c.type_client_airbnb || c.mode_paiement_airbnb || c.statut_airbnb || c.is_airbnb) {
          idsSet.add(c.id);
        }
      });

      const ids = Array.from(idsSet);
      const detailedClients: Client[] = [];
      for (let i = 0; i < ids.length; i += 8) {
        const chunk = ids.slice(i, i + 8);
        const results = await Promise.allSettled(chunk.map((id) => getClient(id)));
        results.forEach((r, idx) => {
          if (r.status === 'fulfilled') {
            detailedClients.push(r.value.data);
          } else {
            const fallback =
              abList.find((c) => c.id === chunk[idx]) || allList.find((c) => c.id === chunk[idx]);
            if (fallback) detailedClients.push(fallback);
          }
        });
      }

      setAirbnbClients((prev) => {
        const map = new Map<number, Client>();
        prev.forEach((c) => {
          if (c.type_client_airbnb || c.trigramme) map.set(c.id, c);
        });
        detailedClients.forEach((c) => map.set(c.id, c));
        return Array.from(map.values()).sort((a, b) =>
          getClientDisplayName(a).localeCompare(getClientDisplayName(b))
        );
      });
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors du chargement des biens et clients.'), 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Live code preview on Bien creation
  useEffect(() => {
    if (activeSubtab !== 'wizard' || editingBien || !wizClientId) {
      if (!editingBien) {
        setWizCodePreview('');
        setWizTrigrammePreview('');
      }
      return;
    }

    let cancelled = false;
    setWizCodeLoading(true);
    previewBienCode(Number(wizClientId), wizVille)
      .then((res) => {
        if (!cancelled) {
          setWizCodePreview(res.data.code || '');
          setWizTrigrammePreview(res.data.trigramme || '');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setWizCodePreview('');
          setWizTrigrammePreview('');
        }
      })
      .finally(() => {
        if (!cancelled) setWizCodeLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSubtab, editingBien, wizClientId, wizVille]);

  // Enforce Rabat rule in wizard state whenever ville changes to Rabat
  useEffect(() => {
    if (wizVille === 'Rabat') {
      setWizServices((prev) => ({
        ...prev,
        linge: false,
        ramassage: false,
      }));
      setWizSetsRechange(0);
    }
  }, [wizVille]);

  const handleOpenClient360 = async (client: Client) => {
    setSelectedClientDetail(client);
    setActiveSubtab('client');
    setLoadingDetail(true);
    try {
      const res = await getClient(client.id);
      setSelectedClientDetail(res.data);
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de charger la fiche client complète.'), 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleOpenBien360 = async (bien: Bien) => {
    setSelectedBienDetail(bien);
    setActiveSubtab('bien');
    setLoadingDetail(true);
    try {
      const [bienRes, cmdsRes] = await Promise.all([
        getBien(bien.id),
        getCommandesAirbnb({ bien: bien.id, page_size: 50 }),
      ]);
      setSelectedBienDetail(bienRes.data);
      setBienCommandes(extractResults<CommandeAirbnb>(cmdsRes.data));
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de charger la fiche bien complète.'), 'error');
    } finally {
      setLoadingDetail(false);
    }
  };

  const resetWizardForm = (preselectedClientId?: number) => {
    setEditingBien(null);
    setWizardStep(1);
    setShowAllCrmInSelect(false);
    setWizClientId(preselectedClientId ? String(preselectedClientId) : '');
    setWizCodePreview('');
    setWizTrigrammePreview('');
    setWizNom('');
    setWizVille('Casablanca');
    setWizQuartier('');
    setWizAdresse('');
    setWizComplementAdresse('');
    setWizEtagePorte('');
    setWizTypologie('2ch');
    setWizChambres(2);
    setWizSdb(1);
    setWizCouchages([{ type: 'Lit double', quantite: 1 }]);
    setNewCouchageType('');
    setNewCouchageQty(1);
    setWizAutresPieces('Salon, Cuisine');
    setWizZoneEloignee(false);
    setWizAccesType('boite_cle');
    setWizAccesDetail('');
    setWizGardienNom('');
    setWizGardienHoraires('');
    setWizServices({ menage: true, linge: true, ramassage: true, reassort: true });
    setWizSetsRechange(3);
    setWizSetComposition({ ...DEFAULT_SET_COMPOSITION });
    setWizConsignes([]);
    setNewConsigneInput('');
    setWizPhotosAttendues([...DEFAULT_PHOTOS_ATTENDUES]);
    setNewPhotoAttendueInput('');
    setWizPhotoPrincipale('');
    setWizPhotoAcces('');
    setWizIcalUrl('');
  };

  const handleStartCreateBien = (preselectedClientId?: number) => {
    resetWizardForm(preselectedClientId);
    setActiveSubtab('wizard');
  };

  const handleStartEditBien = async (bien: Bien) => {
    setActionBusyId(bien.id);
    try {
      const res = await getBien(bien.id);
      const b = res.data;
      setEditingBien(b);
      setWizardStep(1);
      setWizClientId(String(b.client));
      setWizCodePreview(b.code);
      setWizTrigrammePreview(b.client_trigramme || '');
      setWizNom(b.nom_bien || '');
      setWizVille(b.ville || 'Casablanca');
      setWizQuartier(b.quartier || '');
      setWizAdresse(b.adresse || '');
      setWizComplementAdresse(b.complement_adresse || '');
      setWizEtagePorte(b.etage_porte || '');
      setWizTypologie(b.typologie || '2ch');
      setWizChambres(b.chambres ?? getRoomDefaultsForTypology(b.typologie));
      setWizSdb(b.salles_de_bain ?? 1);
      setWizCouchages(
        b.couchages && b.couchages.length > 0
          ? b.couchages.map((c) => ({ type: c.type, quantite: c.quantite }))
          : []
      );
      setWizAutresPieces(b.autres_pieces || '');
      setWizZoneEloignee(Boolean(b.zone_eloignee));
      setWizAccesType(b.acces_type || 'boite_cle');
      setWizAccesDetail(b.acces_detail || '');
      setWizGardienNom(b.gardien_nom || '');
      setWizGardienHoraires(b.gardien_horaires || '');

      const isRabat = b.ville === 'Rabat';
      const srvList = Array.isArray(b.services_souscrits) ? b.services_souscrits : [];
      setWizServices({
        menage: srvList.length === 0 ? true : srvList.includes('menage'),
        linge: isRabat ? false : srvList.includes('linge'),
        ramassage: isRabat ? false : srvList.includes('ramassage'),
        reassort: srvList.includes('reassort'),
      });
      setWizSetsRechange(isRabat ? 0 : b.sets_rechange_client ?? 0);
      setWizSetComposition(
        b.set_composition && Object.keys(b.set_composition).length > 0
          ? { ...DEFAULT_SET_COMPOSITION, ...b.set_composition }
          : { ...DEFAULT_SET_COMPOSITION }
      );
      setWizConsignes(b.consignes || []);
      setWizPhotosAttendues(
        b.photos_attendues && b.photos_attendues.length > 0
          ? b.photos_attendues
          : [...DEFAULT_PHOTOS_ATTENDUES]
      );
      setWizPhotoPrincipale(b.photo_principale || '');
      setWizPhotoAcces(b.photo_acces || '');
      setWizIcalUrl(b.ical_url || '');
      setActiveSubtab('wizard');
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de charger les détails du bien à modifier.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveBienWizard = async () => {
    if (!wizClientId) {
      addToast('Veuillez sélectionner un client.', 'error');
      setWizardStep(1);
      return;
    }
    if (!wizNom.trim() || !wizQuartier.trim() || !wizAdresse.trim()) {
      addToast('Nom du bien, quartier et adresse complète sont requis.', 'error');
      setWizardStep(1);
      return;
    }
    if (!wizAccesDetail.trim()) {
      addToast('Veuillez renseigner les détails d’accès au bien.', 'error');
      setWizardStep(2);
      return;
    }

    const servicesArr: string[] = [];
    if (wizServices.menage) servicesArr.push('menage');
    if (!isRabatSelected && wizServices.linge) servicesArr.push('linge');
    if (!isRabatSelected && wizServices.ramassage) servicesArr.push('ramassage');
    if (wizServices.reassort) servicesArr.push('reassort');

    const payload: Partial<Bien> = {
      client: Number(wizClientId),
      nom_bien: wizNom.trim(),
      ville: wizVille,
      quartier: wizQuartier.trim(),
      adresse: wizAdresse.trim(),
      complement_adresse: wizComplementAdresse.trim(),
      etage_porte: wizEtagePorte.trim(),
      typologie: wizTypologie,
      chambres: Number(wizChambres) || 0,
      salles_de_bain: Number(wizSdb) || 1,
      couchages: wizCouchages,
      autres_pieces: wizAutresPieces.trim(),
      zone_eloignee: wizZoneEloignee,
      acces_type: wizAccesType,
      acces_detail: wizAccesDetail.trim(),
      gardien_nom: wizGardienNom.trim(),
      gardien_horaires: wizGardienHoraires.trim(),
      services_souscrits: servicesArr,
      sets_rechange_client: isRabatSelected ? 0 : Number(wizSetsRechange) || 0,
      set_composition: isRabatSelected ? {} : wizSetComposition,
      consignes: wizConsignes,
      photos_attendues: wizPhotosAttendues,
      photo_principale: wizPhotoPrincipale || undefined,
      photo_acces: wizPhotoAcces || undefined,
      ical_url: wizIcalUrl.trim() || undefined,
    };

    setWizSaving(true);
    try {
      if (editingBien) {
        const res = await updateBien(editingBien.id, payload);
        addToast(`Bien ${res.data.code} mis à jour avec succès.`, 'success');
        await fetchData();
        await handleOpenBien360(res.data);
      } else {
        const res = await createBien(payload);
        addToast(`Bien ${res.data.code} créé avec succès.`, 'success');
        await fetchData();
        await handleOpenBien360(res.data);
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de l’enregistrement du bien.'), 'error');
    } finally {
      setWizSaving(false);
    }
  };

  const handleOpenCreateClient = () => {
    setEditingClient(null);
    setClFirstName('');
    setClLastName('');
    setClEntityName('');
    setClPhone('');
    setClWhatsapp('');
    setClEmail('');
    setClAddress('');
    setClCity('Casablanca');
    setClNeighborhood('');
    setClTrigramme('');
    setClTypeAirbnb('conciergerie');
    setClModePaiement('passage');
    setClStatutAirbnb('actif');
    setClDateDemarrage(new Date().toISOString().slice(0, 10));
    setClContratSigne(false);
    setClContratDate('');
    setClContratUrl('');
    setClNotes('');
    setIsClientModalOpen(true);
  };

  const handleOpenEditClient = async (client: Client) => {
    setActionBusyId(client.id);
    try {
      const res = await getClient(client.id);
      const c = res.data;
      setEditingClient(c);
      setClFirstName(c.first_name || '');
      setClLastName(c.last_name || '');
      setClEntityName(c.entity_name || '');
      setClPhone(c.phone || '');
      setClWhatsapp(c.whatsapp || '');
      setClEmail(c.email || '');
      setClAddress(c.address || '');
      setClCity(c.city || 'Casablanca');
      setClNeighborhood(c.neighborhood || '');
      setClTrigramme(c.trigramme || '');
      setClTypeAirbnb(c.type_client_airbnb || 'conciergerie');
      setClModePaiement(c.mode_paiement_airbnb || 'passage');
      setClStatutAirbnb(c.statut_airbnb || 'actif');
      setClDateDemarrage(c.date_demarrage_airbnb ? c.date_demarrage_airbnb.slice(0, 10) : '');
      setClContratSigne(Boolean(c.contrat_signe_airbnb));
      setClContratDate(c.contrat_signe_date_airbnb ? c.contrat_signe_date_airbnb.slice(0, 10) : '');
      setClContratUrl(c.contrat_signe_url_airbnb || '');
      setClNotes(c.avis_commercial || '');
      setIsClientModalOpen(true);
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de charger les données client.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clPhone.trim() || (!clFirstName.trim() && !clEntityName.trim() && !clLastName.trim())) {
      addToast('Le nom / raison sociale et le téléphone du client sont obligatoires.', 'error');
      return;
    }

    const payload: Record<string, unknown> = {
      first_name: clFirstName.trim() || clEntityName.trim(),
      last_name: clLastName.trim() || '',
      entity_name: clEntityName.trim(),
      phone: clPhone.trim(),
      whatsapp: clWhatsapp.trim() || clPhone.trim(),
      email: clEmail.trim(),
      address: clAddress.trim(),
      city: clCity.trim() || 'Casablanca',
      neighborhood: clNeighborhood.trim(),
      segment: clTypeAirbnb === 'particulier' ? 'particulier' : 'entreprise',
      type_client_airbnb: clTypeAirbnb,
      mode_paiement_airbnb: clModePaiement,
      statut_airbnb: clStatutAirbnb,
      date_demarrage_airbnb: clDateDemarrage || null,
      contrat_signe_airbnb: clContratSigne || Boolean(clContratUrl),
      contrat_signe_date_airbnb:
        clContratDate || (clContratSigne || clContratUrl ? new Date().toISOString().slice(0, 10) : null),
      contrat_signe_url_airbnb: clContratUrl || '',
      avis_commercial: clNotes.trim(),
    };

    if (!editingClient && clTrigramme.trim()) {
      payload.trigramme = clTrigramme.trim().toUpperCase().slice(0, 3);
    }

    setClSaving(true);
    try {
      if (editingClient) {
        const res = await updateClient(editingClient.id, payload as Partial<Client>);
        addToast(`Client ${getClientDisplayName(res.data)} mis à jour.`, 'success');
        setAirbnbClients((prev) => prev.map((c) => (c.id === res.data.id ? res.data : c)));
        if (selectedClientDetail?.id === res.data.id) {
          setSelectedClientDetail(res.data);
        }
      } else {
        const res = await createClient(payload as Partial<Client>);
        addToast(
          `Client Airbnb ${getClientDisplayName(res.data)} (${res.data.trigramme || 'trigramme auto'}) créé.`,
          'success'
        );
        setAirbnbClients((prev) =>
          [res.data, ...prev.filter((c) => c.id !== res.data.id)].sort((a, b) =>
            getClientDisplayName(a).localeCompare(getClientDisplayName(b))
          )
        );
        setAllCrmClients((prev) => [res.data, ...prev.filter((c) => c.id !== res.data.id)]);
        if (activeSubtab === 'wizard') {
          setWizClientId(String(res.data.id));
        }
      }
      setIsClientModalOpen(false);
      await fetchData();
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la sauvegarde du client.'), 'error');
    } finally {
      setClSaving(false);
    }
  };

  const handleToggleActivationBien = async (bien: Bien) => {
    const activate = !bien.is_active || bien.statut_activation === 'en_validation';
    setActionBusyId(bien.id);
    try {
      const res = activate ? await activerBien(bien.id) : await desactiverBien(bien.id);
      addToast(
        activate
          ? `Bien ${bien.code} activé et opérationnel.`
          : `Bien ${bien.code} désactivé.`,
        'success'
      );
      await fetchData();
      if (selectedBienDetail?.id === bien.id) {
        if (res.data?.bien) {
          setSelectedBienDetail(res.data.bien);
        } else {
          const refreshed = await getBien(bien.id);
          setSelectedBienDetail(refreshed.data);
        }
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de modifier le statut d’activation.'), 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleOpenIcalModal = (bien: Bien) => {
    setIcalBien(bien);
    setIcalInputUrl(bien.ical_url || '');
    setIcalLastResult(null);
  };

  const handleSaveAndSyncIcal = async (syncAfter: boolean) => {
    if (!icalBien) return;
    if (!icalInputUrl.trim()) {
      addToast('Veuillez saisir une URL iCal valide.', 'error');
      return;
    }
    setIcalBusy(true);
    try {
      await connecterBienIcal(icalBien.id, { ical_url: icalInputUrl.trim(), sync_now: false });
      if (syncAfter) {
        const res = await syncBienIcal(icalBien.id);
        setIcalLastResult(res.data);
        addToast(
          `iCal synchronisé (${res.data.events_found ?? 0} événement(s), ${res.data.created_turnovers ?? 0} turnover(s) créé(s)).`,
          'success'
        );
      } else {
        addToast(`Lien iCal enregistré pour ${icalBien.code}.`, 'success');
      }
      await fetchData();
      const refreshed = await getBien(icalBien.id);
      setIcalBien(refreshed.data);
      if (selectedBienDetail?.id === icalBien.id) {
        setSelectedBienDetail(refreshed.data);
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la synchronisation iCal.'), 'error');
    } finally {
      setIcalBusy(false);
    }
  };

  const handleSyncExistingIcalOnly = async () => {
    if (!icalBien) return;
    setIcalBusy(true);
    try {
      const res = await syncBienIcal(icalBien.id);
      setIcalLastResult(res.data);
      addToast(
        `Sync terminée : ${res.data.events_found ?? 0} événement(s), ${res.data.created_turnovers ?? 0} proposition(s) créée(s).`,
        'success'
      );
      await fetchData();
      const refreshed = await getBien(icalBien.id);
      setIcalBien(refreshed.data);
      if (selectedBienDetail?.id === icalBien.id) {
        setSelectedBienDetail(refreshed.data);
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la synchronisation iCal.'), 'error');
    } finally {
      setIcalBusy(false);
    }
  };

  const handleRetirerIcal = async () => {
    if (!icalBien) return;
    setIcalBusy(true);
    try {
      await retirerBienIcal(icalBien.id);
      setIcalInputUrl('');
      setIcalLastResult(null);
      addToast(`Flux iCal retiré pour ${icalBien.code}.`, 'info');
      await fetchData();
      const refreshed = await getBien(icalBien.id);
      setIcalBien(refreshed.data);
      if (selectedBienDetail?.id === icalBien.id) {
        setSelectedBienDetail(refreshed.data);
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Impossible de retirer le flux iCal.'), 'error');
    } finally {
      setIcalBusy(false);
    }
  };

  const handleConfirmAnnulerBascule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!basculeClient || !basculeMotif.trim()) {
      addToast('Un motif écrit est obligatoire pour annuler la bascule mensuelle.', 'error');
      return;
    }
    setBasculeSubmitting(true);
    try {
      await annulerBasculeMensuelle({ client_id: basculeClient.id, motif: basculeMotif.trim() });
      addToast(
        `Bascule mensuelle annulée pour ${getClientDisplayName(basculeClient)} (paiement au passage conservé).`,
        'success'
      );
      setBasculeClient(null);
      setBasculeMotif('');
      await fetchData();
      if (selectedClientDetail?.id === basculeClient.id) {
        const refreshed = await getClient(basculeClient.id);
        setSelectedClientDetail(refreshed.data);
      }
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de l’annulation de la bascule mensuelle.'), 'error');
    } finally {
      setBasculeSubmitting(false);
    }
  };

  const filteredBiens = useMemo(() => {
    return biens.filter((b) => {
      const q = search.toLowerCase().trim();
      const matchSearch =
        !q ||
        b.code.toLowerCase().includes(q) ||
        (b.nom_bien && b.nom_bien.toLowerCase().includes(q)) ||
        b.quartier.toLowerCase().includes(q) ||
        b.ville.toLowerCase().includes(q) ||
        (b.client_name && b.client_name.toLowerCase().includes(q));
      const matchClient = clientFilter === 'all' || String(b.client) === clientFilter;
      const matchVille = villeFilter === 'all' || b.ville === villeFilter;
      const matchTypo = typologyFilter === 'all' || b.typologie === typologyFilter;
      const matchZone =
        zoneFilter === 'all' || (zoneFilter === 'eloignee' ? b.zone_eloignee : !b.zone_eloignee);
      const matchActivation =
        activationFilter === 'all' ||
        b.statut_activation === activationFilter ||
        (activationFilter === 'actif' && b.is_active && b.statut_activation !== 'en_validation') ||
        (activationFilter === 'inactif' && !b.is_active && b.statut_activation !== 'en_validation');
      return matchSearch && matchClient && matchVille && matchTypo && matchZone && matchActivation;
    });
  }, [biens, search, clientFilter, villeFilter, typologyFilter, zoneFilter, activationFilter]);

  const filteredClients = useMemo(() => {
    return airbnbClients.filter((c) => {
      const q = clientSearch.toLowerCase().trim();
      const dName = getClientDisplayName(c).toLowerCase();
      const matchSearch =
        !q ||
        dName.includes(q) ||
        (c.trigramme && c.trigramme.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q));
      const matchType = clientTypeFilter === 'all' || c.type_client_airbnb === clientTypeFilter;
      const matchStatut = clientStatutFilter === 'all' || c.statut_airbnb === clientStatutFilter;
      return matchSearch && matchType && matchStatut;
    });
  }, [airbnbClients, clientSearch, clientTypeFilter, clientStatutFilter]);

  const enValidationCount = useMemo(
    () => biens.filter((b) => b.statut_activation === 'en_validation').length,
    [biens]
  );

  const renderSeuilBadge = (client: Client) => {
    const activeCount =
      client.nb_biens_actifs_airbnb ??
      biens.filter((b) => b.client === client.id && b.is_active).length;

    if (client.reclassement_preavis_envoye_le) {
      return (
        <span
          className="cb-pill amber"
          title={`Préavis 15 jours envoyé le ${client.reclassement_preavis_envoye_le}`}
        >
          <AlertTriangle size={12} />
          Préavis 15j actif jusqu’au M+1 ({activeCount}/3)
        </span>
      );
    }
    if (client.eligible_conciergerie || activeCount >= 3) {
      return (
        <span className="cb-pill green">
          <CheckCircle2 size={12} />
          Conciergerie 130–300 DH ({activeCount}/3)
        </span>
      );
    }
    return (
      <span className="cb-pill amber">
        <Info size={12} />
        Repli {config?.tarif_repli_standard ?? 240} DH ({activeCount}/3)
      </span>
    );
  };

  const getTarifEstimePourBien = (typologie: TypologieBien, clientObj?: Client | null) => {
    const grillePrice = getConfigPriceForTypology(config, typologie);
    const repli = Number(config?.tarif_repli_standard ?? 240);
    if (!clientObj) return grillePrice;
    return clientObj.eligible_conciergerie ? grillePrice : repli;
  };

  const wizardSelectedClient = useMemo(
    () =>
      airbnbClients.find((c) => String(c.id) === wizClientId) ||
      allCrmClients.find((c) => String(c.id) === wizClientId) ||
      null,
    [airbnbClients, allCrmClients, wizClientId]
  );

  const currentClientBiens = useMemo(
    () => (selectedClientDetail ? biens.filter((b) => b.client === selectedClientDetail.id) : []),
    [biens, selectedClientDetail]
  );

  return (
    <div className="cb-container">
      {/* Page Header */}
      <div className="cb-page-header-row">
        <div className="cb-breadcrumb">
          <span className="cb-breadcrumb-parent">Module Airbnb</span>
          <span className="cb-breadcrumb-sep">&rsaquo;</span>
          <span className="cb-breadcrumb-current">Clients &amp; Biens</span>
          {activeSubtab === 'client' && selectedClientDetail && (
            <>
              <span className="cb-breadcrumb-sep">&rsaquo;</span>
              <span className="cb-breadcrumb-current">
                Client {selectedClientDetail.trigramme ? `[${selectedClientDetail.trigramme}] ` : ''}
                {getClientDisplayName(selectedClientDetail)}
              </span>
            </>
          )}
          {activeSubtab === 'bien' && selectedBienDetail && (
            <>
              <span className="cb-breadcrumb-sep">&rsaquo;</span>
              <span className="cb-breadcrumb-current">
                Bien {selectedBienDetail.code} — {selectedBienDetail.nom_bien || selectedBienDetail.quartier}
              </span>
            </>
          )}
          {activeSubtab === 'wizard' && (
            <>
              <span className="cb-breadcrumb-sep">&rsaquo;</span>
              <span className="cb-breadcrumb-current">
                {editingBien ? `Modifier ${editingBien.code}` : 'Nouveau Bien'}
              </span>
            </>
          )}
        </div>

        <div className="cb-header-buttons">
          <button
            className="cb-btn-secondary"
            onClick={fetchData}
            disabled={loading}
            title="Actualiser"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          {canEditClientsBiens && (
            <>
              <button className="cb-btn-secondary" onClick={handleOpenCreateClient}>
                <Users size={15} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                Nouveau Client Airbnb
              </button>
              <button className="cb-btn-primary" onClick={() => handleStartCreateBien()}>
                <Plus size={16} />
                Nouveau Bien
              </button>
            </>
          )}
        </div>
      </div>

      {/* Subtabs */}
      <nav className="cb-subtabs-nav" aria-label="Sous-vues Clients & Biens">
        <button
          className={`cb-subtab-btn ${activeSubtab === 'listing' ? 'active' : ''}`}
          onClick={() => setActiveSubtab('listing')}
        >
          <Building2 size={15} />
          Catalogue Biens
          <span className="cb-subtab-badge">{biens.length}</span>
        </button>

        <button
          className={`cb-subtab-btn ${activeSubtab === 'clients' ? 'active' : ''}`}
          onClick={() => setActiveSubtab('clients')}
        >
          <Users size={15} />
          Clients Airbnb &amp; Conciergeries
          <span className="cb-subtab-badge">{airbnbClients.length}</span>
        </button>

        {selectedClientDetail && (
          <button
            className={`cb-subtab-btn ${activeSubtab === 'client' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('client')}
          >
            <UserCheck size={15} />
            Fiche Client : {selectedClientDetail.trigramme || getClientDisplayName(selectedClientDetail)}
          </button>
        )}

        {selectedBienDetail && (
          <button
            className={`cb-subtab-btn ${activeSubtab === 'bien' ? 'active' : ''}`}
            onClick={() => setActiveSubtab('bien')}
          >
            <Building2 size={15} />
            Fiche Bien : {selectedBienDetail.code}
          </button>
        )}

        {canEditClientsBiens && (
          <button
            className={`cb-subtab-btn ${activeSubtab === 'wizard' ? 'active' : ''}`}
            onClick={() => {
              if (activeSubtab !== 'wizard') handleStartCreateBien();
            }}
          >
            <Sparkles size={15} />
            {editingBien ? `Édition ${editingBien.code}` : 'Nouveau Bien'}
          </button>
        )}
      </nav>

      {/* KPI Strip (from getBienStats) */}
      <div className="cb-kpi-grid">
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">Total Biens Enregistrés</div>
          <div className="cb-kpi-value">{stats ? stats.total_biens : biens.length}</div>
          <div className="cb-kpi-sub">
            {enValidationCount} en attente de validation
          </div>
        </div>
        <div className="cb-kpi-card">
          <div className="cb-kpi-label">Biens Actifs</div>
          <div className="cb-kpi-value">
            {stats ? stats.biens_actifs : biens.filter((b) => b.is_active).length}
          </div>
          <div className="cb-kpi-sub">Prêts pour turnovers</div>
        </div>
        <div className="cb-kpi-card gold">
          <div className="cb-kpi-label">Clients Conciergerie</div>
          <div className="cb-kpi-value">{stats ? stats.clients_conciergerie : '—'}</div>
          <div className="cb-kpi-sub">Seuil &ge; 3 biens (130–300 DH)</div>
        </div>
        <div className="cb-kpi-card blue">
          <div className="cb-kpi-label">Biens Zone Éloignée</div>
          <div className="cb-kpi-value">
            {stats ? stats.biens_zone_eloignee : biens.filter((b) => b.zone_eloignee).length}
          </div>
          <div className="cb-kpi-sub">+{config?.supplement_zone_eloignee ?? 50} DH / passage</div>
        </div>
        <div className="cb-kpi-card alert">
          <div className="cb-kpi-label">Clients sous Seuil (&lt; 3)</div>
          <div className="cb-kpi-value">{stats ? stats.clients_sous_seuil_alerte : '—'}</div>
          <div className="cb-kpi-sub">
            Tarif repli {config?.tarif_repli_standard ?? 240} DH ou préavis
          </div>
        </div>
      </div>

      {/* Validation queue alert banner when portal-submitted biens need activation */}
      {enValidationCount > 0 && activeSubtab === 'listing' && (
        <div className="cb-banner-warning">
          <AlertTriangle size={20} />
          <div style={{ flex: 1 }}>
            <div className="cb-banner-title">
              {enValidationCount} bien(s) soumis via le portail en attente de validation
            </div>
            <div style={{ fontSize: '0.82rem', color: '#78350f' }}>
              Vérifiez la fiche et cliquez sur « Activer » (Responsable Commercial / Modérateur / Admin).
            </div>
          </div>
          <button
            className="cb-btn-secondary cb-btn-sm"
            onClick={() => setActivationFilter('en_validation')}
          >
            Filtrer en validation
          </button>
        </div>
      )}

      {/* ==================== TAB 1: CATALOGUE BIENS ==================== */}
      {activeSubtab === 'listing' && (
        <>
          <div className="cb-toolbar">
            <div className="cb-toolbar-left cb-filter-row" style={{ flex: 1 }}>
              <div className="cb-search-wrapper" style={{ minWidth: 230 }}>
                <Search size={15} className="cb-search-icon" />
                <input
                  type="text"
                  className="cb-search-input"
                  placeholder="Code (GBE001), nom, quartier, client..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="cb-filter-select"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                aria-label="Filtrer par client"
              >
                <option value="all">Tous les clients</option>
                {airbnbClients.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.trigramme ? `[${c.trigramme}] ` : ''}
                    {getClientDisplayName(c)}
                  </option>
                ))}
              </select>

              <select
                className="cb-filter-select"
                value={villeFilter}
                onChange={(e) => setVilleFilter(e.target.value)}
                aria-label="Filtrer par ville"
              >
                <option value="all">Toutes villes</option>
                {VILLES_DISPO.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                className="cb-filter-select"
                value={typologyFilter}
                onChange={(e) => setTypologyFilter(e.target.value)}
                aria-label="Filtrer par typologie"
              >
                <option value="all">Toutes typologies</option>
                {Object.entries(TYPOLOGY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                className="cb-filter-select"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                aria-label="Filtrer par zone"
              >
                <option value="all">Toutes zones</option>
                <option value="eloignee">Zone éloignée (+50 DH)</option>
                <option value="standard">Zone standard</option>
              </select>

              <select
                className="cb-filter-select"
                value={activationFilter}
                onChange={(e) => setActivationFilter(e.target.value)}
                aria-label="Filtrer par statut activation"
              >
                <option value="all">Tous statuts</option>
                <option value="actif">Actif</option>
                <option value="en_validation">En validation</option>
                <option value="inactif">Inactif</option>
              </select>
            </div>
          </div>

          <div className="cb-table-card">
            {loading ? (
              <div className="cb-empty-state">Chargement du catalogue des biens...</div>
            ) : filteredBiens.length === 0 ? (
              <div className="cb-empty-state">
                Aucun bien ne correspond à ces critères.
                {canEditClientsBiens && (
                  <div style={{ marginTop: '0.75rem' }}>
                    <button className="cb-btn-primary" onClick={() => handleStartCreateBien()}>
                      <Plus size={15} /> Créer un bien
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="cb-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Bien &amp; Localisation</th>
                      <th>Client</th>
                      <th>Typologie &amp; Zone</th>
                      <th>Linge &amp; Filets</th>
                      <th>iCal</th>
                      <th>Statut</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredBiens.map((b) => {
                      const clientObj = airbnbClients.find((c) => c.id === b.client);
                      const isRabat = b.ville === 'Rabat';
                      return (
                        <tr key={b.id}>
                          <td>
                            <button
                              className="cb-code-badge"
                              style={{ border: 'none', cursor: 'pointer' }}
                              onClick={() => handleOpenBien360(b)}
                              title="Ouvrir la Fiche Bien 360°"
                            >
                              {b.code}
                            </button>
                          </td>
                          <td>
                            <div
                              style={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}
                              onClick={() => handleOpenBien360(b)}
                            >
                              {b.nom_bien || b.quartier}
                            </div>
                            <div
                              style={{
                                fontSize: '0.78rem',
                                color: '#64748b',
                                display: 'flex',
                                gap: 6,
                                alignItems: 'center',
                              }}
                            >
                              <MapPin size={12} /> {b.ville} &middot; {b.quartier}
                            </div>
                          </td>
                          <td>
                            <button
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                cursor: 'pointer',
                                textAlign: 'left',
                                color: '#00473E',
                                fontWeight: 700,
                              }}
                              onClick={() => {
                                if (clientObj) handleOpenClient360(clientObj);
                              }}
                            >
                              {clientObj?.trigramme ? `[${clientObj.trigramme}] ` : ''}
                              {b.client_name || getClientDisplayName(clientObj)}
                            </button>
                            {clientObj?.statut_airbnb === 'suspendu' && (
                              <div>
                                <span className="cb-pill red" style={{ marginTop: 3 }}>
                                  Client suspendu
                                </span>
                              </div>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span className="cb-tag-typology">
                                {TYPOLOGY_LABELS[b.typologie] || b.typologie}
                              </span>
                              {b.zone_eloignee ? (
                                <span className="cb-tag-zone">Zone éloignée (+50 DH)</span>
                              ) : (
                                <span className="cb-tag-standard">Zone standard</span>
                              )}
                            </div>
                          </td>
                          <td>
                            {isRabat ? (
                              <span className="cb-pill amber">Rabat : ménage seul</span>
                            ) : (
                              <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                                <div>{b.sets_rechange_client} set(s) rechange</div>
                                <div style={{ color: '#64748b', fontSize: '0.74rem' }}>
                                  {b.stock_filets_count ?? 0} filet(s) au bureau
                                </div>
                              </div>
                            )}
                          </td>
                          <td>
                            {canEditClientsBiens ? (
                              <button
                                className="cb-btn-secondary cb-btn-sm"
                                onClick={() => handleOpenIcalModal(b)}
                                title="Gérer le calendrier iCal"
                              >
                                <Calendar size={13} />
                                {b.ical_url ? 'Connecté' : 'Connecter'}
                              </button>
                            ) : b.ical_url ? (
                              <span className="cb-pill green">Connecté</span>
                            ) : (
                              <span className="cb-pill slate">Non connecté</span>
                            )}
                          </td>
                          <td>
                            {b.statut_activation === 'en_validation' ? (
                              <span className="cb-pill amber">En validation</span>
                            ) : b.is_active ? (
                              <span className="cb-pill green">Actif</span>
                            ) : (
                              <span className="cb-pill red">Inactif</span>
                            )}
                          </td>
                          <td>
                            <div className="cb-actions-cell">
                              <button
                                className="cb-btn-secondary cb-btn-sm"
                                onClick={() => handleOpenBien360(b)}
                                title="Voir fiche 360°"
                              >
                                Fiche
                              </button>
                              {canEditClientsBiens && (
                                <button
                                  className="cb-btn-secondary cb-btn-sm"
                                  onClick={() => handleStartEditBien(b)}
                                  disabled={actionBusyId === b.id}
                                  title="Modifier ce bien"
                                >
                                  <Edit3 size={13} />
                                </button>
                              )}
                              {(!b.is_active || b.statut_activation === 'en_validation') &&
                                canActivateBien && (
                                  <button
                                    className="cb-btn-primary cb-btn-sm"
                                    onClick={() => handleToggleActivationBien(b)}
                                    disabled={actionBusyId === b.id}
                                  >
                                    <Power size={13} />
                                    Activer
                                  </button>
                                )}
                              {b.is_active &&
                                b.statut_activation !== 'en_validation' &&
                                canDeactivateBien && (
                                  <button
                                    className="cb-btn-danger cb-btn-sm"
                                    onClick={() => handleToggleActivationBien(b)}
                                    disabled={actionBusyId === b.id}
                                    title="Désactiver ce bien"
                                  >
                                    <Power size={13} />
                                  </button>
                                )}
                              {b.is_active && canCreateCommande && (
                                <button
                                  className="cb-btn-primary cb-btn-sm"
                                  onClick={() => navigate(`/airbnb/nouvelle-commande?bienId=${b.id}`)}
                                  title="Créer une commande pour ce bien"
                                >
                                  <Plus size={13} /> Commander
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== TAB 2: CLIENTS AIRBNB & CONCIERGERIES ==================== */}
      {activeSubtab === 'clients' && (
        <>
          <div className="cb-toolbar">
            <div className="cb-toolbar-left cb-filter-row" style={{ flex: 1 }}>
              <div className="cb-search-wrapper" style={{ minWidth: 240 }}>
                <Search size={15} className="cb-search-icon" />
                <input
                  type="text"
                  className="cb-search-input"
                  placeholder="Nom, trigramme (GBE), téléphone, email..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                />
              </div>

              <select
                className="cb-filter-select"
                value={clientTypeFilter}
                onChange={(e) => setClientTypeFilter(e.target.value)}
              >
                <option value="all">Tous types Airbnb</option>
                <option value="conciergerie">Conciergerie</option>
                <option value="particulier">Particulier</option>
                <option value="agence">Agence</option>
                <option value="autre">Autre</option>
              </select>

              <select
                className="cb-filter-select"
                value={clientStatutFilter}
                onChange={(e) => setClientStatutFilter(e.target.value)}
              >
                <option value="all">Tous statuts</option>
                <option value="actif">Actif</option>
                <option value="suspendu">Suspendu</option>
              </select>
            </div>

            {canEditClientsBiens && (
              <button className="cb-btn-primary" onClick={handleOpenCreateClient}>
                <Plus size={16} /> Nouveau Client Airbnb
              </button>
            )}
          </div>

          <div className="cb-table-card">
            {loading ? (
              <div className="cb-empty-state">Chargement des clients Airbnb...</div>
            ) : filteredClients.length === 0 ? (
              <div className="cb-empty-state">Aucun client Airbnb trouvé.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="cb-table">
                  <thead>
                    <tr>
                      <th>Trigramme</th>
                      <th>Client &amp; Contact</th>
                      <th>Type &amp; Paiement</th>
                      <th>Biens &amp; Seuil Conciergerie</th>
                      <th>Probatoire 2 mois</th>
                      <th>Contrat &amp; Statut</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredClients.map((c) => {
                      const isProbatoire =
                        Boolean(c.en_periode_probatoire) ||
                        (Boolean(c.probatoire_jusqu_au) && !c.probatoire_bascule_annulee);
                      return (
                        <tr key={c.id}>
                          <td>
                            <span className="cb-code-badge" title="Trigramme permanent (lecture seule)">
                              {c.trigramme || '—'}
                            </span>
                          </td>
                          <td>
                            <div
                              style={{ fontWeight: 700, color: '#0f172a', cursor: 'pointer' }}
                              onClick={() => handleOpenClient360(c)}
                            >
                              {getClientDisplayName(c)}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                              {c.phone} {c.email ? `· ${c.email}` : ''}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span
                                className="cb-pill slate"
                                style={{ width: 'fit-content', textTransform: 'capitalize' }}
                              >
                                {c.type_client_airbnb || c.segment || 'conciergerie'}
                              </span>
                              <span
                                className={`cb-pill ${c.mode_paiement_airbnb === 'mensuel' ? 'teal' : 'slate'}`}
                                style={{ width: 'fit-content' }}
                              >
                                {c.mode_paiement_airbnb === 'mensuel'
                                  ? 'Facturation mensuelle'
                                  : 'Paiement au passage'}
                              </span>
                            </div>
                          </td>
                          <td>{renderSeuilBadge(c)}</td>
                          <td>
                            {c.probatoire_bascule_annulee ? (
                              <span className="cb-pill slate">Bascule annulée</span>
                            ) : isProbatoire ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                <span className="cb-pill teal">
                                  Probatoire 2 mois {c.probatoire_jusqu_au ? `(${c.probatoire_jusqu_au})` : ''}
                                </span>
                                {canAnnulerBascule && (
                                  <button
                                    className="cb-btn-danger cb-btn-sm"
                                    onClick={() => {
                                      setBasculeClient(c);
                                      setBasculeMotif('');
                                    }}
                                  >
                                    Annuler bascule mensuelle
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>—</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              {c.contrat_signe_airbnb ? (
                                <span className="cb-pill green" style={{ width: 'fit-content' }}>
                                  <CheckCircle2 size={12} /> Contrat signé
                                  {c.contrat_signe_date_airbnb ? ` (${c.contrat_signe_date_airbnb})` : ''}
                                </span>
                              ) : (
                                <span className="cb-pill amber" style={{ width: 'fit-content' }}>
                                  Contrat en attente
                                </span>
                              )}
                              {c.statut_airbnb === 'suspendu' ? (
                                <span className="cb-pill red" style={{ width: 'fit-content' }}>
                                  <ShieldAlert size={12} /> Suspendu
                                </span>
                              ) : (
                                <span className="cb-pill green" style={{ width: 'fit-content' }}>
                                  Actif
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <div className="cb-actions-cell">
                              <button
                                className="cb-btn-secondary cb-btn-sm"
                                onClick={() => handleOpenClient360(c)}
                              >
                                Fiche 360°
                              </button>
                              {canEditClientsBiens && (
                                <>
                                  <button
                                    className="cb-btn-secondary cb-btn-sm"
                                    onClick={() => handleOpenEditClient(c)}
                                    disabled={actionBusyId === c.id}
                                    title="Modifier client"
                                  >
                                    <Edit3 size={13} />
                                  </button>
                                  <button
                                    className="cb-btn-primary cb-btn-sm"
                                    onClick={() => handleStartCreateBien(c.id)}
                                  >
                                    <Plus size={13} /> Bien
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* ==================== TAB 3: FICHE CLIENT 360° ==================== */}
      {activeSubtab === 'client' && selectedClientDetail && (
        <div className="cb-detail-card">
          <div className="cb-banner-header">
            <div className="cb-banner-left">
              <div className="cb-trigramme-circle">
                {selectedClientDetail.trigramme ||
                  getClientDisplayName(selectedClientDetail).slice(0, 3).toUpperCase()}
              </div>
              <div>
                <div className="cb-banner-title-text">
                  {getClientDisplayName(selectedClientDetail)}
                </div>
                <div className="cb-banner-subtitle-text">
                  {selectedClientDetail.type_client_airbnb || 'Conciergerie'} &middot;{' '}
                  {selectedClientDetail.city || 'Maroc'} &middot;{' '}
                  {selectedClientDetail.mode_paiement_airbnb === 'mensuel'
                    ? 'Mensuel'
                    : 'Au passage'}
                </div>
              </div>
            </div>
            <div className="cb-banner-actions">
              {selectedClientDetail.whatsapp && (
                <a
                  href={`https://wa.me/${selectedClientDetail.whatsapp.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="cb-btn-whatsapp"
                >
                  <Phone size={15} /> WhatsApp
                </a>
              )}
              {canEditClientsBiens && (
                <>
                  <button
                    className="cb-btn-secondary"
                    onClick={() => handleOpenEditClient(selectedClientDetail)}
                  >
                    <Edit3 size={15} /> Modifier Client
                  </button>
                  <button
                    className="cb-btn-primary"
                    onClick={() => handleStartCreateBien(selectedClientDetail.id)}
                  >
                    <Plus size={15} /> Ajouter un Bien
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="cb-detail-body">
            {loadingDetail && (
              <div style={{ marginBottom: '1rem', fontSize: '0.84rem', color: '#64748b' }}>
                Actualisation de la fiche client...
              </div>
            )}

            <div className="cb-grid-2col">
              <div className="cb-section-box">
                <div className="cb-section-box-title">
                  <ShieldAlert size={16} /> Statut Commercial, Seuil &amp; Probatoire
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>{renderSeuilBadge(selectedClientDetail)}</div>
                  <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                    <strong>Trigramme :</strong>{' '}
                    <span className="cb-code-badge">{selectedClientDetail.trigramme || '—'}</span>{' '}
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>(non modifiable)</span>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                    <strong>Statut compte :</strong>{' '}
                    {selectedClientDetail.statut_airbnb === 'suspendu' ? (
                      <span className="cb-pill red">Suspendu (impayés / blocage commandes)</span>
                    ) : (
                      <span className="cb-pill green">Actif</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                    <strong>Démarrage Airbnb :</strong>{' '}
                    {selectedClientDetail.date_demarrage_airbnb || 'Non renseigné'}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#334155' }}>
                    <strong>Période probatoire (2 mois au passage) :</strong>{' '}
                    {selectedClientDetail.probatoire_bascule_annulee
                      ? 'Bascule mensuelle annulée manuellement'
                      : selectedClientDetail.en_periode_probatoire ||
                        selectedClientDetail.probatoire_jusqu_au
                      ? `En cours jusqu’au ${selectedClientDetail.probatoire_jusqu_au || 'fin 2 mois'}`
                      : 'Terminée / Non applicable'}
                  </div>
                  {canAnnulerBascule &&
                    (selectedClientDetail.en_periode_probatoire ||
                      selectedClientDetail.mode_paiement_airbnb === 'mensuel') &&
                    !selectedClientDetail.probatoire_bascule_annulee && (
                      <div>
                        <button
                          className="cb-btn-danger cb-btn-sm"
                          onClick={() => {
                            setBasculeClient(selectedClientDetail);
                            setBasculeMotif('');
                          }}
                        >
                          Annuler bascule mensuelle
                        </button>
                      </div>
                    )}
                </div>
              </div>

              <div className="cb-section-box">
                <div className="cb-section-box-title">
                  <FileText size={16} /> Coordonnées &amp; Contrat Signé Airbnb
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.85rem' }}>
                  <div>
                    <strong>Téléphone :</strong> {selectedClientDetail.phone}
                  </div>
                  <div>
                    <strong>Email :</strong> {selectedClientDetail.email || '—'}
                  </div>
                  <div>
                    <strong>Adresse :</strong> {selectedClientDetail.address || '—'} (
                    {selectedClientDetail.city})
                  </div>
                  <div>
                    <strong>Contrat signé :</strong>{' '}
                    {selectedClientDetail.contrat_signe_airbnb ? (
                      <span className="cb-pill green">
                        Signé{' '}
                        {selectedClientDetail.contrat_signe_date_airbnb
                          ? `le ${selectedClientDetail.contrat_signe_date_airbnb}`
                          : ''}
                      </span>
                    ) : (
                      <span className="cb-pill amber">Non signé</span>
                    )}
                  </div>
                  {selectedClientDetail.contrat_signe_url_airbnb && (
                    <div>
                      <a
                        href={resolveAirbnbMediaUrl(selectedClientDetail.contrat_signe_url_airbnb)}
                        target="_blank"
                        rel="noreferrer"
                        className="cb-btn-secondary cb-btn-sm"
                        style={{ textDecoration: 'none' }}
                      >
                        <ExternalLink size={13} /> Voir le document contrat
                      </a>
                    </div>
                  )}
                  {selectedClientDetail.avis_commercial && (
                    <div
                      style={{
                        color: '#475569',
                        background: '#f8fafc',
                        padding: '0.5rem',
                        borderRadius: 6,
                      }}
                    >
                      {selectedClientDetail.avis_commercial}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="cb-section-box" style={{ marginTop: '1.25rem' }}>
              <div className="cb-section-box-title">
                <Building2 size={16} /> Biens rattachés ({currentClientBiens.length})
              </div>
              {currentClientBiens.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: '0.85rem' }}>
                  Aucun bien rattaché pour ce client.
                </div>
              ) : (
                <table className="cb-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Nom</th>
                      <th>Ville &amp; Quartier</th>
                      <th>Typologie</th>
                      <th>Statut</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentClientBiens.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <span className="cb-code-badge">{b.code}</span>
                        </td>
                        <td style={{ fontWeight: 700 }}>{b.nom_bien || b.quartier}</td>
                        <td>
                          {b.ville} &middot; {b.quartier}
                        </td>
                        <td>{TYPOLOGY_LABELS[b.typologie] || b.typologie}</td>
                        <td>
                          {b.statut_activation === 'en_validation' ? (
                            <span className="cb-pill amber">En validation</span>
                          ) : b.is_active ? (
                            <span className="cb-pill green">Actif</span>
                          ) : (
                            <span className="cb-pill red">Inactif</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="cb-actions-cell">
                            <button
                              className="cb-btn-secondary cb-btn-sm"
                              onClick={() => handleOpenBien360(b)}
                            >
                              Ouvrir fiche
                            </button>
                            {b.is_active && canCreateCommande && (
                              <button
                                className="cb-btn-primary cb-btn-sm"
                                onClick={() => navigate(`/airbnb/nouvelle-commande?bienId=${b.id}`)}
                              >
                                + Commander
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: FICHE BIEN 360° ==================== */}
      {activeSubtab === 'bien' && selectedBienDetail && (
        <div className="cb-detail-card">
          <div className="cb-banner-header">
            <div className="cb-banner-left">
              <div className="cb-trigramme-circle">{selectedBienDetail.code}</div>
              <div>
                <div className="cb-banner-title-text">
                  {selectedBienDetail.nom_bien || selectedBienDetail.quartier}
                </div>
                <div className="cb-banner-subtitle-text">
                  {selectedBienDetail.ville} &middot; {selectedBienDetail.quartier} &middot;{' '}
                  {TYPOLOGY_LABELS[selectedBienDetail.typologie] || selectedBienDetail.typologie}
                </div>
              </div>
            </div>
            <div className="cb-banner-actions">
              {canEditClientsBiens && (
                <>
                  <button
                    className="cb-btn-secondary"
                    onClick={() => handleStartEditBien(selectedBienDetail)}
                  >
                    <Edit3 size={15} /> Modifier
                  </button>
                  <button
                    className="cb-btn-secondary"
                    onClick={() => handleOpenIcalModal(selectedBienDetail)}
                  >
                    <Calendar size={15} /> iCal
                  </button>
                </>
              )}
              {(!selectedBienDetail.is_active ||
                selectedBienDetail.statut_activation === 'en_validation') &&
                canActivateBien && (
                  <button
                    className="cb-btn-primary"
                    onClick={() => handleToggleActivationBien(selectedBienDetail)}
                    disabled={actionBusyId === selectedBienDetail.id}
                  >
                    <Power size={15} /> Activer le bien
                  </button>
                )}
              {selectedBienDetail.is_active &&
                selectedBienDetail.statut_activation !== 'en_validation' &&
                canDeactivateBien && (
                  <button
                    className="cb-btn-danger"
                    onClick={() => handleToggleActivationBien(selectedBienDetail)}
                    disabled={actionBusyId === selectedBienDetail.id}
                  >
                    <Power size={15} /> Désactiver
                  </button>
                )}
              {selectedBienDetail.is_active && canCreateCommande && (
                <button
                  className="cb-btn-primary"
                  onClick={() => navigate(`/airbnb/nouvelle-commande?bienId=${selectedBienDetail.id}`)}
                >
                  <Plus size={15} /> + Commander
                </button>
              )}
            </div>
          </div>

          <div className="cb-detail-body">
            {loadingDetail && (
              <div style={{ marginBottom: '1rem', fontSize: '0.84rem', color: '#64748b' }}>
                Chargement des détails complets du bien...
              </div>
            )}

            {selectedBienDetail.ville === 'Rabat' && (
              <div className="cb-rabat-banner">
                <AlertTriangle size={18} />
                <span>
                  Rabat : ménage uniquement — module linge et ramassage désactivés pour ce bien.
                </span>
              </div>
            )}

            {selectedBienDetail.typologie === 'villa_riad' && (
              <div className="cb-banner-info" style={{ marginBottom: '1rem' }}>
                <Info size={18} />
                <span>
                  Typologie Villa / Riad : <strong>2 intervenantes requises</strong> lors de l’assignation.
                </span>
              </div>
            )}

            <div className="cb-grid-2col">
              {/* Identification & Accès */}
              <div className="cb-section-box">
                <div className="cb-section-box-title">
                  <KeyRound size={16} /> Localisation &amp; Accès
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.85rem' }}>
                  <div>
                    <strong>Client :</strong> {selectedBienDetail.client_name}{' '}
                    {selectedBienDetail.client_trigramme
                      ? `(${selectedBienDetail.client_trigramme})`
                      : ''}
                  </div>
                  <div>
                    <strong>Adresse complète :</strong>{' '}
                    {selectedBienDetail.adresse || 'Non disponible pour ce profil'}
                  </div>
                  {selectedBienDetail.complement_adresse && (
                    <div>
                      <strong>Complément :</strong> {selectedBienDetail.complement_adresse}
                    </div>
                  )}
                  {selectedBienDetail.etage_porte && (
                    <div>
                      <strong>Étage / Porte :</strong> {selectedBienDetail.etage_porte}
                    </div>
                  )}
                  <div className="cb-sensitive-callout">
                    <div className="cb-sensitive-callout-header">
                      <KeyRound size={14} />{' '}
                      {ACCES_LABELS[selectedBienDetail.acces_type] || selectedBienDetail.acces_type}
                    </div>
                    <div className="cb-sensitive-callout-body">
                      {selectedBienDetail.acces_detail || '—'}
                      {selectedBienDetail.gardien_nom && (
                        <div style={{ marginTop: 4 }}>
                          Gardien : <strong>{selectedBienDetail.gardien_nom}</strong>{' '}
                          {selectedBienDetail.gardien_horaires
                            ? `(${selectedBienDetail.gardien_horaires})`
                            : ''}
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <strong>Composition :</strong> {selectedBienDetail.chambres} chambre(s),{' '}
                    {selectedBienDetail.salles_de_bain} SDB
                  </div>
                  {selectedBienDetail.couchages && selectedBienDetail.couchages.length > 0 && (
                    <div>
                      <strong>Couchages :</strong>{' '}
                      {selectedBienDetail.couchages
                        .map((c) => `${c.quantite}x ${c.type}`)
                        .join(', ')}
                    </div>
                  )}
                  {selectedBienDetail.autres_pieces && (
                    <div>
                      <strong>Autres pièces :</strong> {selectedBienDetail.autres_pieces}
                    </div>
                  )}
                </div>
              </div>

              {/* Tarification, Linge & Photos */}
              <div className="cb-section-box">
                <div className="cb-section-box-title">
                  <Shirt size={16} /> Linge, Consignes &amp; iCal
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                  <div className="cb-pricing-box">
                    <div className="cb-pricing-row">
                      <span>Grille applicable</span>
                      <strong>
                        {selectedBienDetail.is_seuil_conciergerie
                          ? 'Conciergerie (130–300 DH)'
                          : `Tarif repli (${config?.tarif_repli_standard ?? 240} DH)`}
                      </strong>
                    </div>
                    <div className="cb-pricing-row">
                      <span>Zone éloignée</span>
                      <strong>
                        {selectedBienDetail.zone_eloignee
                          ? `Oui (+${config?.supplement_zone_eloignee ?? 50} DH)`
                          : 'Non (Standard)'}
                      </strong>
                    </div>
                    <div className="cb-pricing-row">
                      <span>Sets de rechange chez le client</span>
                      <strong>
                        {selectedBienDetail.ville === 'Rabat'
                          ? 'Désactivé (Rabat)'
                          : `${selectedBienDetail.sets_rechange_client} set(s)`}
                      </strong>
                    </div>
                    <div className="cb-pricing-row">
                      <span>Stock filets au bureau</span>
                      <strong>{selectedBienDetail.stock_filets_count ?? 0} filet(s)</strong>
                    </div>
                  </div>

                  {selectedBienDetail.ville !== 'Rabat' &&
                    selectedBienDetail.set_composition &&
                    Object.keys(selectedBienDetail.set_composition).length > 0 && (
                      <div>
                        <strong style={{ display: 'block', marginBottom: 6 }}>
                          Composition du set :
                        </strong>
                        <div className="cb-linen-composition-grid">
                          {Object.entries(selectedBienDetail.set_composition).map(([k, qty]) => (
                            <div key={k} className="cb-linen-pill">
                              <span className="cb-linen-pill-qty">{qty}</span>
                              <span className="cb-linen-pill-name">{k.replace(/_/g, ' ')}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  <div>
                    <strong>Consignes permanentes :</strong>
                    {selectedBienDetail.consignes && selectedBienDetail.consignes.length > 0 ? (
                      <ul style={{ margin: '0.35rem 0 0 1.2rem', padding: 0 }}>
                        {selectedBienDetail.consignes.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    ) : (
                      <span style={{ color: '#64748b', marginLeft: 6 }}>Aucune consigne</span>
                    )}
                  </div>

                  <div>
                    <strong>Flux iCal :</strong>{' '}
                    {selectedBienDetail.ical_url ? (
                      <span className="cb-pill green">Connecté</span>
                    ) : (
                      <span className="cb-pill slate">Non connecté</span>
                    )}
                    {selectedBienDetail.ical_derniere_lecture && (
                      <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: 8 }}>
                        Dernière lecture :{' '}
                        {new Date(selectedBienDetail.ical_derniere_lecture).toLocaleString('fr-FR')}
                      </span>
                    )}
                  </div>

                  {(selectedBienDetail.photo_principale || selectedBienDetail.photo_acces) && (
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                      {selectedBienDetail.photo_principale && (
                        <div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 4 }}>
                            Photo principale
                          </div>
                          <img
                            src={selectedBienDetail.photo_principale}
                            alt="Photo principale du bien"
                            style={{
                              width: 110,
                              height: 80,
                              objectFit: 'cover',
                              borderRadius: 8,
                              cursor: 'pointer',
                              border: '1px solid #cbd5e1',
                            }}
                            onClick={() =>
                              setActiveLightboxImg(selectedBienDetail.photo_principale || null)
                            }
                          />
                        </div>
                      )}
                      {selectedBienDetail.photo_acces && (
                        <div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 4 }}>
                            Photo accès
                          </div>
                          <img
                            src={selectedBienDetail.photo_acces}
                            alt="Photo accès du bien"
                            style={{
                              width: 110,
                              height: 80,
                              objectFit: 'cover',
                              borderRadius: 8,
                              cursor: 'pointer',
                              border: '1px solid #cbd5e1',
                            }}
                            onClick={() =>
                              setActiveLightboxImg(selectedBienDetail.photo_acces || null)
                            }
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Historique des commandes du bien */}
            <div className="cb-section-box" style={{ marginTop: '1.25rem' }}>
              <div className="cb-section-box-title">
                <FileText size={16} /> Dernières commandes sur ce bien ({bienCommandes.length})
              </div>
              {bienCommandes.length === 0 ? (
                <div style={{ color: '#64748b', fontSize: '0.84rem' }}>
                  Aucune commande enregistrée pour ce bien.
                </div>
              ) : (
                <table className="cb-table">
                  <thead>
                    <tr>
                      <th>Numéro</th>
                      <th>Date &amp; Heure</th>
                      <th>Nature linge</th>
                      <th>Statut</th>
                      <th>Total</th>
                      <th style={{ textAlign: 'right' }}>Dossier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bienCommandes.map((cmd) => (
                      <tr key={cmd.id}>
                        <td>
                          <span className="cb-code-badge">{cmd.numero}</span>
                        </td>
                        <td>
                          {cmd.date_prestation} à {cmd.heure_prestation?.slice(0, 5)}
                        </td>
                        <td>{cmd.nature_linge}</td>
                        <td>
                          <span className="cb-pill slate">{cmd.statut}</span>
                        </td>
                        <td>{cmd.total_ttc ?? 0} DH</td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="cb-btn-secondary cb-btn-sm"
                            onClick={() => navigate(`/airbnb/commandes?commandeId=${cmd.id}`)}
                          >
                            Ouvrir dossier
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: WIZARD CREATE / EDIT BIEN ==================== */}
      {activeSubtab === 'wizard' && canEditClientsBiens && (
        <div className="cb-wizard-card">
          <div className="cb-wizard-stepper">
            <div
              className={`cb-wizard-step ${wizardStep === 1 ? 'active' : wizardStep > 1 ? 'done' : ''}`}
              onClick={() => setWizardStep(1)}
              style={{ cursor: 'pointer' }}
            >
              <span className="cb-wizard-step-num">1</span>
              <span>Identification &amp; Localisation</span>
            </div>
            <div
              className={`cb-wizard-step ${wizardStep === 2 ? 'active' : wizardStep > 2 ? 'done' : ''}`}
              onClick={() => setWizardStep(2)}
              style={{ cursor: 'pointer' }}
            >
              <span className="cb-wizard-step-num">2</span>
              <span>Typologie, Composition &amp; Accès</span>
            </div>
            <div
              className={`cb-wizard-step ${wizardStep === 3 ? 'active' : ''}`}
              onClick={() => setWizardStep(3)}
              style={{ cursor: 'pointer' }}
            >
              <span className="cb-wizard-step-num">3</span>
              <span>Linge, Consignes &amp; Photos</span>
            </div>
          </div>

          <div className="cb-wizard-body">
            {wizardStep === 1 && (
              <>
                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Client propriétaire / Conciergerie <span className="req">*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <select
                        className="cb-form-select"
                        value={wizClientId}
                        onChange={(e) => setWizClientId(e.target.value)}
                        disabled={Boolean(editingBien)}
                      >
                        <option value="">-- Sélectionner un client --</option>
                        <optgroup label="Clients Airbnb">
                          {airbnbClients.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.trigramme ? `[${c.trigramme}] ` : ''}
                              {getClientDisplayName(c)}
                            </option>
                          ))}
                        </optgroup>
                        {showAllCrmInSelect && (
                          <optgroup label="Autres clients CRM">
                            {allCrmClients
                              .filter((c) => !airbnbClients.some((a) => a.id === c.id))
                              .map((c) => (
                                <option key={c.id} value={String(c.id)}>
                                  {getClientDisplayName(c)}
                                </option>
                              ))}
                          </optgroup>
                        )}
                      </select>
                      {!editingBien && (
                        <button
                          type="button"
                          className="cb-btn-secondary cb-btn-sm"
                          onClick={handleOpenCreateClient}
                          title="Créer un client Airbnb"
                        >
                          <Plus size={14} />
                        </button>
                      )}
                    </div>
                    {!editingBien && (
                      <label
                        style={{
                          fontSize: '0.75rem',
                          color: '#64748b',
                          display: 'flex',
                          gap: 6,
                          marginTop: 4,
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={showAllCrmInSelect}
                          onChange={(e) => setShowAllCrmInSelect(e.target.checked)}
                        />
                        Afficher aussi tous les clients CRM existants
                      </label>
                    )}
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">Code Bien (immuable)</label>
                    <div className="cb-code-preview-card" style={{ padding: '0.65rem 1rem' }}>
                      {editingBien ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Lock size={15} color="#00473E" />
                          <strong style={{ fontFamily: 'monospace', fontSize: '1.05rem', color: '#00473E' }}>
                            {editingBien.code}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                            (lecture seule — code permanent)
                          </span>
                        </div>
                      ) : wizCodeLoading ? (
                        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                          Calcul de l’aperçu...
                        </span>
                      ) : wizCodePreview ? (
                        <div>
                          <strong style={{ fontFamily: 'monospace', fontSize: '1.1rem', color: '#00473E' }}>
                            {wizCodePreview}
                          </strong>
                          {wizTrigrammePreview && (
                            <span style={{ fontSize: '0.75rem', color: '#475569', marginLeft: 8 }}>
                              (Trigramme {wizTrigrammePreview})
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                          Sélectionnez un client pour générer l’aperçu du code
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Nom du bien <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: Loft Anfa Vue Mer"
                      value={wizNom}
                      onChange={(e) => setWizNom(e.target.value)}
                    />
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Ville <span className="req">*</span>
                    </label>
                    <select
                      className="cb-form-select"
                      value={wizVille}
                      onChange={(e) => setWizVille(e.target.value)}
                    >
                      {VILLES_DISPO.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {isRabatSelected && (
                  <div className="cb-rabat-banner">
                    <AlertTriangle size={20} />
                    <div>
                      <strong>Rabat : ménage uniquement — module linge et ramassage désactivés.</strong>
                      <div style={{ fontSize: '0.78rem', fontWeight: 500 }}>
                        Les options de linge et de ramassage seront grisées afin de pouvoir l’expliquer au client.
                      </div>
                    </div>
                  </div>
                )}

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Quartier <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: Racine, Gauthier, Bouskoura, Dar Bouazza..."
                      value={wizQuartier}
                      onChange={(e) => {
                        const val = e.target.value;
                        setWizQuartier(val);
                        const lower = val.toLowerCase().trim();
                        if (
                          lower &&
                          remoteZonesList.some((z) => lower.includes(z) || z.includes(lower))
                        ) {
                          setWizZoneEloignee(true);
                        }
                      }}
                    />
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Zone éloignée (+{config?.supplement_zone_eloignee ?? 50} DH)
                    </label>
                    <label
                      className={`cb-switch-card ${
                        wizZoneEloignee || quartierMatchesRemoteZone ? 'highlighted' : ''
                      }`}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0f172a' }}>
                          Appliquer le supplément zone éloignée
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                          {quartierMatchesRemoteZone
                            ? 'Quartier détecté automatiquement comme zone éloignée (Bouskoura, Dar Bouazza, etc.)'
                            : 'Cochez pour les zones périphériques'}
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={wizZoneEloignee}
                        onChange={(e) => setWizZoneEloignee(e.target.checked)}
                      />
                    </label>
                  </div>
                </div>

                <div className="cb-form-group">
                  <label className="cb-form-label">
                    Adresse complète <span className="req">*</span>
                  </label>
                  <input
                    type="text"
                    className="cb-form-input"
                    placeholder="Rue, numéro d’immeuble, résidence..."
                    value={wizAdresse}
                    onChange={(e) => setWizAdresse(e.target.value)}
                  />
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Complément d’adresse</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Bâtiment, résidence..."
                      value={wizComplementAdresse}
                      onChange={(e) => setWizComplementAdresse(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Étage / Porte</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: 3e étage, Porte 12"
                      value={wizEtagePorte}
                      onChange={(e) => setWizEtagePorte(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}

            {wizardStep === 2 && (
              <>
                <div className="cb-form-grid-3">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Typologie <span className="req">*</span>
                    </label>
                    <select
                      className="cb-form-select"
                      value={wizTypologie}
                      onChange={(e) => {
                        const typo = e.target.value as TypologieBien;
                        setWizTypologie(typo);
                        if (!editingBien) {
                          setWizChambres(getRoomDefaultsForTypology(typo));
                        }
                      }}
                    >
                      {Object.entries(TYPOLOGY_LABELS).map(([k, label]) => {
                        const price = getTarifEstimePourBien(k as TypologieBien, wizardSelectedClient);
                        return (
                          <option key={k} value={k}>
                            {label} {price ? `— ${price} DH` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">Nombre de chambres</label>
                    <input
                      type="number"
                      min={0}
                      className="cb-form-input"
                      value={wizChambres}
                      onChange={(e) => setWizChambres(Number(e.target.value) || 0)}
                    />
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">Salles de bain</label>
                    <input
                      type="number"
                      min={1}
                      className="cb-form-input"
                      value={wizSdb}
                      onChange={(e) => setWizSdb(Number(e.target.value) || 1)}
                    />
                  </div>
                </div>

                {wizTypologie === 'villa_riad' && (
                  <div className="cb-banner-info" style={{ marginBottom: '1rem' }}>
                    <Info size={18} />
                    <span>
                      <strong>Villa / Riad :</strong> 2 intervenantes seront obligatoires à l’assignation des commandes.
                    </span>
                  </div>
                )}

                <div className="cb-form-group">
                  <label className="cb-form-label">Services souscrits</label>
                  <div className="cb-form-grid-2" style={{ marginBottom: 0 }}>
                    <label className="cb-switch-card">
                      <span>Ménage / Turnover</span>
                      <input type="checkbox" checked={wizServices.menage} disabled />
                    </label>
                    <label className="cb-switch-card">
                      <span>Option Réassort (Essentiel / Confort)</span>
                      <input
                        type="checkbox"
                        checked={wizServices.reassort}
                        onChange={(e) =>
                          setWizServices((s) => ({ ...s, reassort: e.target.checked }))
                        }
                      />
                    </label>
                    <label className={`cb-switch-card ${isRabatSelected ? 'cb-disabled-service' : ''}`}>
                      <div>
                        <div>Service Linge</div>
                        {isRabatSelected && (
                          <div style={{ fontSize: '0.72rem', color: '#9a3412' }}>
                            Désactivé à Rabat
                          </div>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        checked={!isRabatSelected && wizServices.linge}
                        disabled={isRabatSelected}
                        onChange={(e) => setWizServices((s) => ({ ...s, linge: e.target.checked }))}
                      />
                    </label>
                    <label className={`cb-switch-card ${isRabatSelected ? 'cb-disabled-service' : ''}`}>
                      <div>
                        <div>Ramassage &amp; Livraison Runner</div>
                        {isRabatSelected && (
                          <div style={{ fontSize: '0.72rem', color: '#9a3412' }}>
                            Désactivé à Rabat
                          </div>
                        )}
                      </div>
                      <input
                        type="checkbox"
                        checked={!isRabatSelected && wizServices.ramassage}
                        disabled={isRabatSelected}
                        onChange={(e) =>
                          setWizServices((s) => ({ ...s, ramassage: e.target.checked }))
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Couchages &amp; tailles</label>
                    <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <input
                        type="text"
                        className="cb-form-input"
                        placeholder="Ex: Lit Queen 160x200"
                        value={newCouchageType}
                        onChange={(e) => setNewCouchageType(e.target.value)}
                      />
                      <input
                        type="number"
                        min={1}
                        className="cb-form-input"
                        style={{ width: 70 }}
                        value={newCouchageQty}
                        onChange={(e) => setNewCouchageQty(Number(e.target.value) || 1)}
                      />
                      <button
                        type="button"
                        className="cb-btn-secondary"
                        onClick={() => {
                          if (!newCouchageType.trim()) return;
                          setWizCouchages((prev) => [
                            ...prev,
                            { type: newCouchageType.trim(), quantite: newCouchageQty || 1 },
                          ]);
                          setNewCouchageType('');
                          setNewCouchageQty(1);
                        }}
                      >
                        Ajouter
                      </button>
                    </div>
                    <div className="cb-tag-list">
                      {wizCouchages.map((c, idx) => (
                        <div key={idx} className="cb-tag-row">
                          <span>
                            {c.quantite} &times; {c.type}
                          </span>
                          <button
                            type="button"
                            className="cb-btn-secondary cb-btn-sm"
                            onClick={() =>
                              setWizCouchages((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">Autres pièces</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: Salon, Cuisine, Terrasse, Buanderie"
                      value={wizAutresPieces}
                      onChange={(e) => setWizAutresPieces(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Type d’accès <span className="req">*</span>
                    </label>
                    <select
                      className="cb-form-select"
                      value={wizAccesType}
                      onChange={(e) => setWizAccesType(e.target.value as AccesType)}
                    >
                      {Object.entries(ACCES_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Code / Détails d’accès <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: Boîte à clés à gauche #4821"
                      value={wizAccesDetail}
                      onChange={(e) => setWizAccesDetail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Nom du gardien (si applicable)</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={wizGardienNom}
                      onChange={(e) => setWizGardienNom(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Horaires du gardien</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: 08h00 - 20h00"
                      value={wizGardienHoraires}
                      onChange={(e) => setWizGardienHoraires(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}

            {wizardStep === 3 && (
              <>
                {isRabatSelected ? (
                  <div className="cb-rabat-banner">
                    <AlertTriangle size={18} />
                    <span>
                      Rabat : module linge et sets de rechange désactivés. Les paramètres linge sont grisés.
                    </span>
                  </div>
                ) : (
                  <div className="cb-form-grid-2">
                    <div className="cb-form-group">
                      <label className="cb-form-label">Sets de rechange chez le client (3 recommandés)</label>
                      <input
                        type="number"
                        min={0}
                        className="cb-form-input"
                        value={wizSetsRechange}
                        onChange={(e) => setWizSetsRechange(Number(e.target.value) || 0)}
                      />
                    </div>
                    <div className="cb-form-group">
                      <label className="cb-form-label">Composition du set du bien</label>
                      <div className="cb-form-grid-3" style={{ marginBottom: 0, gap: '0.5rem' }}>
                        {Object.entries(wizSetComposition).map(([key, val]) => (
                          <div key={key}>
                            <label style={{ fontSize: '0.7rem', color: '#475569', display: 'block' }}>
                              {key.replace(/_/g, ' ')}
                            </label>
                            <input
                              type="number"
                              min={0}
                              className="cb-form-input"
                              value={val}
                              onChange={(e) =>
                                setWizSetComposition((prev) => ({
                                  ...prev,
                                  [key]: Number(e.target.value) || 0,
                                }))
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Consignes permanentes du bien</label>
                    <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <input
                        type="text"
                        className="cb-form-input"
                        placeholder="Ex: Toujours fermer les volets du salon"
                        value={newConsigneInput}
                        onChange={(e) => setNewConsigneInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="cb-btn-secondary"
                        onClick={() => {
                          if (!newConsigneInput.trim()) return;
                          setWizConsignes((prev) => [...prev, newConsigneInput.trim()]);
                          setNewConsigneInput('');
                        }}
                      >
                        Ajouter
                      </button>
                    </div>
                    <div className="cb-tag-list">
                      {wizConsignes.map((c, idx) => (
                        <div key={idx} className="cb-tag-row">
                          <span>{c}</span>
                          <button
                            type="button"
                            className="cb-btn-secondary cb-btn-sm"
                            onClick={() =>
                              setWizConsignes((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="cb-form-group">
                    <label className="cb-form-label">Photos attendues à la clôture (4 obligatoires)</label>
                    <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
                      <input
                        type="text"
                        className="cb-form-input"
                        placeholder="Ex: Terrasse, Chambre 2"
                        value={newPhotoAttendueInput}
                        onChange={(e) => setNewPhotoAttendueInput(e.target.value)}
                      />
                      <button
                        type="button"
                        className="cb-btn-secondary"
                        onClick={() => {
                          if (!newPhotoAttendueInput.trim()) return;
                          setWizPhotosAttendues((prev) => [...prev, newPhotoAttendueInput.trim()]);
                          setNewPhotoAttendueInput('');
                        }}
                      >
                        Ajouter
                      </button>
                    </div>
                    <div className="cb-tag-list">
                      {wizPhotosAttendues.map((p, idx) => (
                        <div key={idx} className="cb-tag-row">
                          <span>{p}</span>
                          <button
                            type="button"
                            className="cb-btn-secondary cb-btn-sm"
                            onClick={() =>
                              setWizPhotosAttendues((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <AirbnbPhotoUploader
                    label="Photo principale du bien"
                    category="bien"
                    value={wizPhotoPrincipale}
                    onChange={setWizPhotoPrincipale}
                  />
                  <AirbnbPhotoUploader
                    label="Photo de l’accès / boîte à clés"
                    category="bien"
                    value={wizPhotoAcces}
                    onChange={setWizPhotoAcces}
                  />
                </div>

                <div className="cb-form-group">
                  <label className="cb-form-label">URL Calendrier iCal (Airbnb / Booking)</label>
                  <input
                    type="url"
                    className="cb-form-input"
                    placeholder="https://www.airbnb.com/calendar/ical/..."
                    value={wizIcalUrl}
                    onChange={(e) => setWizIcalUrl(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>

          <div className="cb-wizard-footer">
            <div>
              {wizardStep > 1 && (
                <button
                  type="button"
                  className="cb-btn-secondary"
                  onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                >
                  <ChevronLeft size={15} style={{ verticalAlign: '-2px' }} /> Précédent
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                type="button"
                className="cb-btn-secondary"
                onClick={() => setActiveSubtab('listing')}
              >
                Annuler
              </button>
              {wizardStep < 3 ? (
                <button
                  type="button"
                  className="cb-btn-primary"
                  onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                >
                  Suivant <ChevronRight size={15} />
                </button>
              ) : (
                <button
                  type="button"
                  className="cb-btn-primary"
                  onClick={handleSaveBienWizard}
                  disabled={wizSaving}
                >
                  <CheckCircle2 size={16} />
                  {wizSaving
                    ? 'Enregistrement...'
                    : editingBien
                    ? 'Enregistrer les modifications'
                    : 'Créer le bien'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CLIENT CREATE / EDIT ==================== */}
      {isClientModalOpen && (
        <div className="cb-modal-overlay" onClick={() => setIsClientModalOpen(false)}>
          <div className="cb-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="cb-modal-header">
              <h2 className="cb-modal-title">
                {editingClient
                  ? `Modifier Client — ${getClientDisplayName(editingClient)}`
                  : 'Nouveau Client Airbnb'}
              </h2>
              <button className="cb-modal-close" onClick={() => setIsClientModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveClient}>
              <div className="cb-modal-body">
                <div className="cb-form-grid-3">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Prénom / Contact</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clFirstName}
                      onChange={(e) => setClFirstName(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Nom</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clLastName}
                      onChange={(e) => setClLastName(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Société / Conciergerie</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      placeholder="Ex: Atlas Conciergerie"
                      value={clEntityName}
                      onChange={(e) => setClEntityName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cb-form-grid-3">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Téléphone <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clPhone}
                      onChange={(e) => setClPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">WhatsApp</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clWhatsapp}
                      onChange={(e) => setClWhatsapp(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Email</label>
                    <input
                      type="email"
                      className="cb-form-input"
                      value={clEmail}
                      onChange={(e) => setClEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cb-form-grid-3">
                  <div className="cb-form-group">
                    <label className="cb-form-label">
                      Trigramme {editingClient ? '(Verrouillé)' : '(Auto si vide)'}
                    </label>
                    <input
                      type="text"
                      maxLength={3}
                      className="cb-form-input"
                      placeholder="Ex: GBE"
                      value={clTrigramme}
                      disabled={Boolean(editingClient)}
                      onChange={(e) => setClTrigramme(e.target.value.toUpperCase())}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Type Client Airbnb</label>
                    <select
                      className="cb-form-select"
                      value={clTypeAirbnb}
                      onChange={(e) =>
                        setClTypeAirbnb(
                          e.target.value as 'conciergerie' | 'particulier' | 'agence' | 'autre'
                        )
                      }
                    >
                      <option value="conciergerie">Conciergerie</option>
                      <option value="particulier">Particulier</option>
                      <option value="agence">Agence</option>
                      <option value="autre">Autre</option>
                    </select>
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Mode de paiement Airbnb</label>
                    <select
                      className="cb-form-select"
                      value={clModePaiement}
                      onChange={(e) => setClModePaiement(e.target.value as 'passage' | 'mensuel')}
                    >
                      <option value="passage">Paiement au passage</option>
                      <option value="mensuel">Facturation mensuelle</option>
                    </select>
                  </div>
                </div>

                <div className="cb-form-grid-3">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Ville</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clCity}
                      onChange={(e) => setClCity(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Quartier</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clNeighborhood}
                      onChange={(e) => setClNeighborhood(e.target.value)}
                    />
                  </div>
                  <div className="cb-form-group">
                    <label className="cb-form-label">Date démarrage</label>
                    <input
                      type="date"
                      className="cb-form-input"
                      value={clDateDemarrage}
                      onChange={(e) => setClDateDemarrage(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cb-form-grid-2">
                  <div className="cb-form-group">
                    <label className="cb-form-label">Adresse</label>
                    <input
                      type="text"
                      className="cb-form-input"
                      value={clAddress}
                      onChange={(e) => setClAddress(e.target.value)}
                    />
                  </div>
                  {editingClient && (
                    <div className="cb-form-group">
                      <label className="cb-form-label">Statut Airbnb</label>
                      <select
                        className="cb-form-select"
                        value={clStatutAirbnb}
                        onChange={(e) => setClStatutAirbnb(e.target.value as 'actif' | 'suspendu')}
                      >
                        <option value="actif">Actif</option>
                        <option value="suspendu">Suspendu</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="cb-ical-box">
                  <div className="cb-form-grid-2" style={{ marginBottom: '0.5rem' }}>
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        fontWeight: 700,
                        fontSize: '0.84rem',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={clContratSigne}
                        onChange={(e) => setClContratSigne(e.target.checked)}
                      />
                      Contrat Airbnb signé
                    </label>
                    <div className="cb-form-group" style={{ marginBottom: 0 }}>
                      <label className="cb-form-label">Date signature contrat</label>
                      <input
                        type="date"
                        className="cb-form-input"
                        value={clContratDate}
                        onChange={(e) => setClContratDate(e.target.value)}
                      />
                    </div>
                  </div>
                  <AirbnbPhotoUploader
                    label="Justificatif / Scan contrat signé Airbnb"
                    category="general"
                    value={clContratUrl}
                    onChange={(url) => {
                      setClContratUrl(url);
                      if (url) setClContratSigne(true);
                    }}
                    compact
                  />
                </div>

                <div className="cb-form-group" style={{ marginBottom: 0 }}>
                  <label className="cb-form-label">Notes commerciales</label>
                  <textarea
                    rows={2}
                    className="cb-form-textarea"
                    value={clNotes}
                    onChange={(e) => setClNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="cb-modal-footer">
                <button
                  type="button"
                  className="cb-btn-secondary"
                  onClick={() => setIsClientModalOpen(false)}
                >
                  Annuler
                </button>
                <button type="submit" className="cb-btn-primary" disabled={clSaving}>
                  <CheckCircle2 size={16} />
                  {clSaving ? 'Enregistrement...' : editingClient ? 'Mettre à jour' : 'Créer le client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL ICAL BIEN ==================== */}
      {icalBien && (
        <div className="cb-modal-overlay" onClick={() => setIcalBien(null)}>
          <div className="cb-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
            <div className="cb-modal-header">
              <h2 className="cb-modal-title">Synchronisation iCal — {icalBien.code}</h2>
              <button className="cb-modal-close" onClick={() => setIcalBien(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="cb-modal-body">
              <div className="cb-ical-box">
                <div style={{ fontSize: '0.84rem', color: '#334155', marginBottom: 6 }}>
                  <strong>Statut actuel :</strong>{' '}
                  {icalBien.ical_url ? 'Flux connecté' : 'Aucun flux configuré'}
                </div>
                {icalBien.ical_derniere_lecture && (
                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Dernière synchronisation :{' '}
                    {new Date(icalBien.ical_derniere_lecture).toLocaleString('fr-FR')}
                  </div>
                )}
              </div>

              <div className="cb-form-group">
                <label className="cb-form-label">URL du flux iCal (.ics)</label>
                <input
                  type="url"
                  className="cb-form-input"
                  placeholder="https://www.airbnb.com/calendar/ical/..."
                  value={icalInputUrl}
                  onChange={(e) => setIcalInputUrl(e.target.value)}
                />
              </div>

              {icalLastResult && (
                <div className="cb-banner-info" style={{ marginTop: '0.75rem' }}>
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>Résultat de synchronisation :</strong>{' '}
                    {icalLastResult.events_found ?? 0} événement(s) détecté(s),{' '}
                    <strong>{icalLastResult.created_turnovers ?? 0}</strong> proposition(s) de turnover créée(s).
                    {icalLastResult.error && (
                      <div style={{ color: '#dc2626', marginTop: 4 }}>{icalLastResult.error}</div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div className="cb-modal-footer" style={{ justifyContent: 'space-between' }}>
              <div>
                {icalBien.ical_url && (
                  <button
                    type="button"
                    className="cb-btn-danger"
                    onClick={handleRetirerIcal}
                    disabled={icalBusy}
                  >
                    <XCircle size={15} /> Retirer flux
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {icalBien.ical_url && (
                  <button
                    type="button"
                    className="cb-btn-secondary"
                    onClick={handleSyncExistingIcalOnly}
                    disabled={icalBusy}
                  >
                    <RefreshCw size={14} className={icalBusy ? 'animate-spin' : ''} /> Sync rapide
                  </button>
                )}
                <button
                  type="button"
                  className="cb-btn-primary"
                  onClick={() => handleSaveAndSyncIcal(true)}
                  disabled={icalBusy || !icalInputUrl.trim()}
                >
                  <ArrowRight size={15} /> Connecter &amp; Synchroniser
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL ANNULER BASCULE MENSUELLE ==================== */}
      {basculeClient && (
        <div className="cb-modal-overlay" onClick={() => setBasculeClient(null)}>
          <div className="cb-modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="cb-modal-header">
              <h2 className="cb-modal-title">Annuler la bascule mensuelle</h2>
              <button className="cb-modal-close" onClick={() => setBasculeClient(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmAnnulerBascule}>
              <div className="cb-modal-body">
                <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: 0 }}>
                  Le client <strong>{getClientDisplayName(basculeClient)}</strong> restera en paiement au
                  passage au-delà de sa période probatoire de 2 mois.
                </p>
                <div className="cb-form-group" style={{ marginBottom: 0 }}>
                  <label className="cb-form-label">
                    Motif obligatoire <span className="req">*</span>
                  </label>
                  <textarea
                    rows={3}
                    className="cb-form-textarea"
                    placeholder="Ex: Incidents de paiement durant la période probatoire..."
                    value={basculeMotif}
                    onChange={(e) => setBasculeMotif(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="cb-modal-footer">
                <button
                  type="button"
                  className="cb-btn-secondary"
                  onClick={() => setBasculeClient(null)}
                >
                  Fermer
                </button>
                <button type="submit" className="cb-btn-danger" disabled={basculeSubmitting}>
                  {basculeSubmitting ? 'Validation...' : 'Confirmer l’annulation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL LIGHTBOX PHOTO ==================== */}
      {activeLightboxImg && (
        <div
          className="cb-modal-overlay"
          style={{ background: 'rgba(15, 23, 42, 0.85)' }}
          onClick={() => setActiveLightboxImg(null)}
        >
          <div style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}>
            <button
              className="cb-modal-close"
              style={{ position: 'absolute', top: -12, right: -12 }}
              onClick={() => setActiveLightboxImg(null)}
            >
              <X size={18} />
            </button>
            <img
              src={activeLightboxImg}
              alt="Aperçu"
              style={{ maxWidth: '88vw', maxHeight: '85vh', borderRadius: 12 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
