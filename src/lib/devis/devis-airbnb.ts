import { jsPDF } from "jspdf";
import { renderSubscriptionPlanningPDF } from "./devis-planning-pdf";

/** Format number with regular space as thousands separator (jsPDF can't render non-breaking spaces from toLocaleString) */
const formatNumber = (n: number): string => {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
};

interface Client {
  nom: string;
  telephone: string;
  whatsapp: string;
  email: string;
  adresse: string;
}

interface DevisAirbnbLine {
  designation: string;
  montant: number;
}

interface DevisAirbnbData {
  numero: string;
  date: string;
  client: Client;
  objet: string;
  lignes: DevisAirbnbLine[];
  totalHT: number;
  isHT?: boolean;
  note?: string;
  avanceActive?: boolean;
  avanceType?: 'pourcentage' | 'fixe';
  avancePourcentage?: number;
  avanceFixe?: number;
  avancePaiement?: number;
  demande?: any;
}

export function genererDevisAirbnb(data: DevisAirbnbData, logoBase64?: string, signatureBase64?: string) {
  const doc = new jsPDF('p', 'mm', 'a4');
  const BLUE = [29, 78, 216];
  const MUTED = [107, 114, 128];
  const TEXT = [31, 41, 55];
  const PAGE_W = 210;
  const MARGIN = 20;
  const RIGHT = PAGE_W - MARGIN;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  let y = 24;

  // Header — Logo
  if (logoBase64) {
    try {
      doc.addImage(logoBase64, 'PNG', MARGIN, y - 6, 38, 18);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      doc.text('Premium, tout simplement.', MARGIN, y + 16);
    } catch {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
      doc.text('Agence Ménage', MARGIN, y);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(10);
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      doc.text('Premium, tout simplement.', MARGIN, y + 6);
    }
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
    doc.text('Agence Ménage', MARGIN, y);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text('Premium, tout simplement.', MARGIN, y + 6);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(32);
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text('DEVIS', RIGHT, y, { align: 'right' });
  
  doc.setFontSize(14);
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  doc.text(`N° ${data.numero}`, RIGHT, y + 10, { align: 'right' });
  
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(`Date : ${data.date}`, RIGHT, y + 17, { align: 'right' });
  doc.text('Valable 30 jours', RIGHT, y + 24, { align: 'right' });

  y += 30;
  doc.setDrawColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, RIGHT, y);
  y += 7;

  // Objet
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Objet :', MARGIN, y);
  doc.setFont('helvetica', 'normal');
  doc.text(data.objet, MARGIN + 14, y);
  y += 10;

  // Informations client
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text('INFORMATIONS CLIENT', MARGIN, y);
  y += 2.5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, y, RIGHT, y);
  y += 7;

  const labelX = MARGIN;
  const valueX = MARGIN + 55;
  const infoRows = [
    ['Nom / Prénom', data.client.nom],
    ['Téléphone', data.client.telephone],
    ['WhatsApp', data.client.whatsapp],
    ['Email', data.client.email],
    ['Adresse', data.client.adresse],
  ];

  doc.setFontSize(10);
  infoRows.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
    doc.text(label, labelX, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(55, 65, 81);
    doc.text(value, valueX, y);
    y += 6.5;
  });

  y += 3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  const introTexts = [
    "Merci de nous faire confiance. Vous trouverez ci-dessous notre proposition pour l'entretien de votre bien en location courte durée.",
    "",
    "Nous mettons à votre disposition une femme de ménage pour remettre votre logement en état après chaque départ de voyageur.",
  ];
  for (const para of introTexts) {
    if (para === '') { y += 3; continue; }
    const wrapped = doc.splitTextToSize(para, CONTENT_W);
    doc.text(wrapped, MARGIN, y);
    y += wrapped.length * 5;
  }
  y += 6;

  // Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text('DÉTAIL DE LA PRESTATION', MARGIN, y);
  y += 6;

  const isHT = data.isHT !== false;
  const amountColLabel = isHT ? 'Montant HT' : 'Montant';
  const totalLabel = isHT ? 'TOTAL HT' : 'TOTAL';
  const currencySuffix = isHT ? 'DH HT' : 'DH';

  doc.setFillColor(243, 244, 246);
  doc.rect(MARGIN, y, CONTENT_W, 8, 'F');
  doc.setFontSize(10);
  doc.setTextColor(55, 65, 81);
  doc.text('Désignation', MARGIN + 4, y + 5.5);
  doc.text(amountColLabel, RIGHT - 4, y + 5.5, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  data.lignes.forEach((ligne, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN, y - 4.5, CONTENT_W, 8, 'F');
    }
    doc.text(ligne.designation, MARGIN + 4, y);
    doc.text(`${formatNumber(ligne.montant)} DH`, RIGHT - 4, y, { align: 'right' });
    y += 8;
  });

  doc.setDrawColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y - 4, RIGHT, y - 4);

  doc.setFillColor(239, 246, 255);
  doc.rect(MARGIN, y - 4, CONTENT_W, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  doc.text(totalLabel, RIGHT - 50, y + 2, { align: 'right' });
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text(`${formatNumber(data.totalHT)} ${currencySuffix}`, RIGHT - 4, y + 2, { align: 'right' });
  y += 12;

  if (data.avanceActive) {
    doc.setFillColor(239, 246, 255);
    doc.rect(MARGIN, y - 4, CONTENT_W, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
    const labelAvance = data.avanceType === 'pourcentage'
      ? `Avance requise (${data.avancePourcentage}%)`
      : 'Avance requise';
    doc.text(labelAvance, RIGHT - 65, y + 1.5);
    doc.text(`${formatNumber(data.avancePaiement || 0)} DH`, RIGHT - 4, y + 1.5, { align: 'right' });
    y += 10;
  }

  const pageHeight = doc.internal.pageSize.getHeight();
  const footerThreshold = pageHeight - 40;

  // Check for page break before note
  if (y > footerThreshold - 15) {
    doc.addPage();
    y = 24;
  }

  // Note box
  const defaultNote = isHT
    ? "Tarif préférentiel Conciergerie (3 biens et plus), exprimé en DH HT par passage. À Marrakech, le déplacement (+50 DH/intervenante) est inclus dans la grille. Le service linge et les packs réassort sont disponibles uniquement à Casablanca."
    : "Tarif Hôte (1 à 2 biens) par passage. À partir de 3 biens confiés, le tarif préférentiel Conciergerie (DH HT) s'applique. Le service linge et les packs réassort sont disponibles uniquement à Casablanca.";
  const noteText = `Note : ${data.note || defaultNote}`;
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  const noteWrapped = doc.splitTextToSize(noteText, CONTENT_W - 8);
  const noteBoxH = noteWrapped.length * 4.5 + 8;
  doc.setFillColor(236, 253, 245);
  doc.rect(MARGIN, y, CONTENT_W, noteBoxH, 'F');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(22, 101, 52);
  doc.text('•', MARGIN + 4, y + 6);
  doc.text(noteWrapped, MARGIN + 8, y + 6);
  y += noteBoxH + 6;

  // Options table
  if (y > footerThreshold - 30) {
    doc.addPage();
    y = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text('OPTIONS', MARGIN, y);
  y += 2.5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y, RIGHT, y);
  y += 5;

  // Header
  doc.setFillColor(243, 244, 246);
  doc.rect(MARGIN, y, CONTENT_W, 8, 'F');
  doc.setFontSize(9.5);
  doc.setTextColor(55, 65, 81);
  doc.setFont('helvetica', 'bold');
  doc.text('Option', MARGIN + 4, y + 5.5);
  doc.text('Prix', RIGHT - 4, y + 5.5, { align: 'right' });
  y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);

  const optionsList = [
    { name: "Réassort Essentiel (2 papier hygiénique, 2 eaux, 2 cafés + sucre, 2 thés verts, 1 sac-poubelle, recharge savon mains) — Casablanca", price: "+49 DH" },
    { name: "Réassort Confort (Tout le pack Essentiel + recharge shampoing, après-shampoing et gel douche) — Casablanca", price: "+79 DH" },
    { name: "Vidéo avant / après intervention (preuve filmée)", price: "+10 DH" },
    { name: "Mise à disposition du matériel & produits par l'agence", price: "+29 DH" },
    { name: "Service linge (lavage, séchage, pliage, collecte & livraison) — Casablanca", price: "50 DH / set (+5 DH/pc)" },
  ];

  optionsList.forEach((opt, idx) => {
    const wrappedName = doc.splitTextToSize(opt.name, CONTENT_W - 45);
    const rowHeight = Math.max(8, wrappedName.length * 5);

    if (y + rowHeight > pageHeight - 28) {
      doc.addPage();
      y = 24;
      doc.setFillColor(243, 244, 246);
      doc.rect(MARGIN, y, CONTENT_W, 8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(55, 65, 81);
      doc.text('Option', MARGIN + 4, y + 5.5);
      doc.text('Prix', RIGHT - 4, y + 5.5, { align: 'right' });
      y += 11;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(249, 250, 251);
      doc.rect(MARGIN, y - 4, CONTENT_W, rowHeight, 'F');
    }

    doc.text(wrappedName, MARGIN + 4, y + 1);
    doc.text(opt.price, RIGHT - 4, y + 1, { align: 'right' });
    y += rowHeight;
  });
  y += 6;

  // Check for page break before Conditions section
  if (y > footerThreshold - 20) {
    doc.addPage();
    y = 24;
  }

  // Conditions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(BLUE[0], BLUE[1], BLUE[2]);
  doc.text('CONDITIONS DU SERVICE', MARGIN, y);
  y += 2.5;
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN, y, RIGHT, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  const conditions = [
    "• Le client met à disposition ses produits ménagers et son matériel (torchons, seau, serpillère, raclette, balai), sauf souscription de l'option « Matériel & produits fournis (+29 DH) ».",
    "• Pour le service linge (disponible uniquement à Casablanca), le client doit disposer d'un minimum de 3 sets de linge propre par logement.",
    "• La femme de ménage ne lave pas le linge chez le client et n'utilise pas sa machine à laver. Le lavage est pris en charge par notre équipe en dehors du bien.",
    "• Tarification linge (Casablanca) : 50 DH par set standard (8 pièces), +5 DH par pièce supplémentaire hors set, avec un forfait minimum de 50 DH dès qu'il y a du linge présent.",
    "• Une tolérance de 30 minutes de retard est accordée. Nos intervenantes se déplacent en transport en commun.",
    "• La femme de ménage effectue un tour du bien à son arrivée. En cas de salissure anormale nécessitant une remise en état, un accord écrit du client est requis avant toute facturation supplémentaire.",
    "• La mise en place de vos propres consommables est incluse si vous les fournissez sur place ; les packs Réassort Essentiel (+49 DH) et Confort (+79 DH) sont disponibles en option à Casablanca.",
  ];
  conditions.forEach((c, ci) => {
    const wrapped = doc.splitTextToSize(`${ci + 1}. ${c.replace(/^•\s*/, '')}`, CONTENT_W);
    if (y + wrapped.length * 5 > pageHeight - 28) { doc.addPage(); y = 24; }
    doc.text(wrapped, MARGIN, y);
    y += wrapped.length * 5 + 1.5;
  });

  // Message d'accompagnement
  if (y > pageHeight - 80) {
    doc.addPage();
    y = 24;
  } else {
    y += 8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
  const msgLines = [
    `Bonjour Madame / Monsieur ${data.client.nom},`,
    '',
    "Merci de faire appel à Agence Ménage ! Vous trouverez ci-joint notre proposition pour l'entretien de votre bien Airbnb, afin de remettre votre logement en état après chaque départ de voyageur.",
    '',
    "Votre chargée de clientèle est disponible pour toute question ou pour planifier votre première intervention.",
    '',
    "Cordialement, L'équipe Agence Ménage — 05 22 20 02 39",
  ];
  for (const para of msgLines) {
    if (para === '') { y += 3; continue; }
    const wrapped = doc.splitTextToSize(para, CONTENT_W);
    doc.text(wrapped, MARGIN, y);
    y += wrapped.length * 5;
  }
  y += 6;

  if (data.demande) {
    y = renderSubscriptionPlanningPDF(doc, data.demande, y);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Pour Agence Ménage :', MARGIN, y);
  doc.text('Pour le client :', MARGIN + 95, y);
  y += 4;
  if (signatureBase64) {
    try { doc.addImage(signatureBase64, 'PNG', MARGIN, y, 55, 25); } catch { /* ignore */ }
  }
  y += 28;
  doc.setDrawColor(156, 163, 175);
  doc.line(MARGIN, y, MARGIN + 60, y);
  doc.line(MARGIN + 95, y, MARGIN + 155, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text('Nom et cachet', MARGIN + 30, y, { align: 'center' });
  doc.text('Nom, date et signature précédée', MARGIN + 95, y, { align: 'left' });
  doc.text('de "Bon pour accord"', MARGIN + 95, y + 5, { align: 'left' });

  // Footer sur la dernière page uniquement
  const totalPages = (doc.internal as any).getNumberOfPages?.() ?? doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    if (p === totalPages) {
      doc.setPage(p);
      const footerY = 270;
      doc.setDrawColor(BLUE[0], BLUE[1], BLUE[2]);
      doc.setLineWidth(0.4);
      doc.line(MARGIN, footerY, RIGHT, footerY);
      
      doc.setFont('helvetica', 'bolditalic');
      doc.setFontSize(9);
      doc.setTextColor(TEXT[0], TEXT[1], TEXT[2]);
      doc.text("AGENCE MENAGE SARL AU — Capital 100 000 DH", PAGE_W / 2, footerY + 5.5, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      doc.text("Siège : 96, bd d'Anfa, Rés. Le Printemps d'Anfa, 7e ét., n° 71 · Accueil : 36, bd d'Anfa, Rés. Anafee A, n° 78, Casablanca", PAGE_W / 2, footerY + 10.5, { align: 'center' });
      doc.text("contact@agencemenage.ma  ·  05 22 20 02 39  ·  RC : 704771  ·  IF : 71002832  ·  ICE : 003854034000063", PAGE_W / 2, footerY + 15, { align: 'center' });
    }
  }

  return doc.output('blob');
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function genererDevisAirbnbAvecLogo(data: DevisAirbnbData, logoUrl?: string): Promise<Blob> {
  if (logoUrl) {
    try {
      const logoResponse = await fetch(logoUrl);
      const logoBlob = await logoResponse.blob();
      const logoBase64 = await blobToBase64(logoBlob);
      return genererDevisAirbnb(data, logoBase64);
    } catch {
      return genererDevisAirbnb(data);
    }
  }
  return genererDevisAirbnb(data);
}

export type { DevisAirbnbData };