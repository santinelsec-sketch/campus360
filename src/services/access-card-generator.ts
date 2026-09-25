import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { Buffer } from 'buffer';

// ── Types ────────────────────────────────────────────────────────────────────

export type CardModel = 'moderne' | 'classique' | 'elegant' | 'identite';

export interface IdentiteCardCustomization {
  /** Nom de l'établissement en français (en-tête recto). */
  headerFr?: string;
  /** Nom de l'établissement en arabe (en-tête recto, optionnel). */
  headerAr?: string;
  cardTitle?: string;
  /** Type d'établissement affiché au verso (Collège / Lycée…). */
  schoolTypeLabel?: string;
  /** Adresse affichée au verso, ex: « sis au Quartier Diguel Centre ». */
  quartier?: string;
  bp?: string;
  directorTitle?: string;
  directorPhones?: string;
  validityFr?: string;
  validityAr?: string;
  showFlag?: boolean;
  colors?: {
    /** Fond de la carte (bleu clair par défaut). */
    background?: string;
    /** Couleur des valeursaccentuées (classe, matricule…). */
    accent?: string;
    /** Couleur du titre « CARTE D'IDENTITÉ SCOLAIRE ». */
    title?: string;
  };
}

export interface CardData {
  school: {
    name: string;
    address?: string;
    phone?: string;
    logo?: string;
    stamp?: string;
  };
  student: {
    lastName: string;
    firstName: string;
    class: string;
    matricule: string;
    photo?: string;
    gender?: string;
    dateOfBirth?: string;
  };
  academicYear: string;
  model?: CardModel;
  /** Modèle « Carte d'Identité Scolaire » : champs supplémentaires. */
  placeOfBirth?: string;
  guardianRelationship?: string;
  guardianPhone?: string;
  customization?: IdentiteCardCustomization;
}

// ── Constants (credit card size: ISO/IEC 7810 ID-1) ─────────────────────────

const CARD_W = 85.6;
const CARD_H = 53.98;

async function generateQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      margin: 1,
      width: 120,
      color: {
        dark: '#1B2A4A',
        light: '#FFFFFF',
      },
    });
  } catch (err) {
    console.error('Failed to generate QR code:', err);
    return '';
  }
}

// ── Single Card Renderer on Given doc at (offsetX, offsetY) ────────────────

export async function drawCardOnDoc(
  doc: jsPDF,
  data: CardData,
  ox: number,
  oy: number,
  model: CardModel = 'moderne'
): Promise<void> {
  const qrPayload = JSON.stringify({
    mat: data.student.matricule,
    nom: `${data.student.lastName} ${data.student.firstName}`,
    cls: data.student.class,
    an: data.academicYear,
    ec: data.school.name,
  });

  const qrDataUrl = await generateQrDataUrl(qrPayload);

  if (model === 'classique') {
    drawClassicCard(doc, data, ox, oy, qrDataUrl);
  } else if (model === 'elegant') {
    drawElegantCard(doc, data, ox, oy, qrDataUrl);
  } else if (model === 'identite') {
    drawIdentiteRecto(doc, data, ox, oy);
  } else {
    drawModernCard(doc, data, ox, oy, qrDataUrl);
  }
}

// ── 4. MODÈLE « CARTE D'IDENTITÉ SCOLAIRE » (Recto / Verso, personnalisable) ─

interface IdentiteTheme {
  background: string;
  accent: string;
  title: string;
  wave: string;
}

function identiteTheme(data: CardData): IdentiteTheme {
  const c = data.customization?.colors ?? {};
  return {
    background: c.background || '#C9E8F5',
    accent: c.accent || '#1D6FB8',
    title: c.title || '#D01F26',
    wave: '#E8F6FC',
  };
}

/**
 * Rend un texte arabe (ou tout texte à modelage complexe) via le canvas du
 * navigateur — jsPDF ne gère ni l'arabe ni le RTL — et renvoie un PNG dataURL.
 */
function complexTextToDataUrl(
  text: string,
  px: number,
  color: string,
  weight: string = 'bold'
): string | null {
  if (typeof document === 'undefined' || !text.trim()) return null;
  try {
    const canvas = document.createElement('canvas');
    const measure = canvas.getContext('2d');
    if (!measure) return null;
    const font = `${weight} ${px}px Tahoma, "Segoe UI", "Noto Naskh Arabic", Arial, sans-serif`;
    measure.font = font;
    const w = Math.ceil(measure.measureText(text).width) + 10;
    canvas.width = Math.max(w, 4);
    canvas.height = Math.ceil(px * 1.8);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.font = font;
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Fond bleu clair avec vagues claires, commun au recto et au verso. */
function drawIdentiteBackground(doc: jsPDF, ox: number, oy: number, theme: IdentiteTheme): void {
  doc.setFillColor(theme.background);
  doc.rect(ox, oy, CARD_W, CARD_H, 'F');

  // Vagues décoratives : grands cercles clairs débordants
  doc.setFillColor(theme.wave);
  doc.circle(ox + 68, oy + 60, 26, 'F');
  doc.circle(ox + 88, oy + 52, 22, 'F');
  doc.circle(ox - 6, oy + 58, 18, 'F');

  // Bordure noire fine
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.5);
  doc.rect(ox + 0.4, oy + 0.4, CARD_W - 0.8, CARD_H - 0.8, 'S');
}

/** Drapeau du Tchad (3 bandes verticales bleu / jaune / rouge). */
function drawChadFlag(doc: jsPDF, x: number, y: number, w: number, h: number): void {
  const stripe = w / 3;
  doc.setFillColor(0, 43, 127);
  doc.rect(x, y, stripe, h, 'F');
  doc.setFillColor(254, 203, 0);
  doc.rect(x + stripe, y, stripe, h, 'F');
  doc.setFillColor(198, 12, 48);
  doc.rect(x + 2 * stripe, y, stripe, h, 'F');
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.2);
  doc.rect(x, y, w, h, 'S');
}

function drawIdentiteRecto(doc: jsPDF, data: CardData, ox: number, oy: number): void {
  const theme = identiteTheme(data);
  const custom = data.customization ?? {};
  drawIdentiteBackground(doc, ox, oy, theme);

  // ── En-tête : logo + nom FR + nom AR + drapeau ──
  doc.setFillColor(255, 255, 255);
  doc.rect(ox + 0.8, oy + 0.8, CARD_W - 1.6, 11.5, 'F');

  if (data.school.logo) {
    try {
      doc.addImage(data.school.logo, 'PNG', ox + 2, oy + 1.4, 9, 9);
    } catch { /* skip */ }
  }

  const headerFr = custom.headerFr || data.school.name;
  const headerX = data.school.logo ? ox + 12.5 : ox + 6;
  const headerW = CARD_W - (data.school.logo ? 26 : 14);

  doc.setTextColor(20, 20, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(headerFr, headerX + headerW / 2, oy + 5, { align: 'center', maxWidth: headerW });

  const headerAr = custom.headerAr;
  if (headerAr) {
    const arPng = complexTextToDataUrl(headerAr, 26, '#111111', 'bold');
    if (arPng) {
      try {
        const ratio = 2.6;
        const w = headerW;
        const h = Math.min(w / ratio, 4.6);
        doc.addImage(arPng, 'PNG', headerX + headerW / 2 - w / 2, oy + 7, w, h);
      } catch { /* skip */ }
    }
  }

  if (custom.showFlag !== false) {
    drawChadFlag(doc, ox + CARD_W - 12.5, oy + 2.2, 9.5, 7.5);
  }

  // ── Titre encadré rouge ──
  const title = custom.cardTitle || "CARTE D'IDENTITÉ SCOLAIRE";
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(theme.title);
  const titleW = doc.getTextWidth(title) + 8;
  const titleX = ox + (CARD_W - titleW) / 2;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.5);
  doc.rect(titleX, oy + 13.5, titleW, 6.4, 'FD');
  doc.text(title, ox + CARD_W / 2, oy + 17.8, { align: 'center' });

  // ── Champs élève (gauche) ──
  const fields: Array<{ label: string; value: string; color?: [number, number, number] }> = [
    { label: 'Nom:', value: data.student.lastName.toUpperCase() },
    { label: 'Prénoms:', value: data.student.firstName },
    {
      label: 'Date de Naissance:', value: data.student.dateOfBirth ?? '-',
      color: [208, 31, 38],
    },
    { label: 'lieu de Naissance:', value: data.placeOfBirth || '-' },
    { label: 'classe:', value: data.student.class, color: hexToRgbTuple(theme.accent) },
    { label: 'Matricule:', value: data.student.matricule, color: hexToRgbTuple(theme.accent) },
    { label: 'Lien de Parenté:', value: data.guardianRelationship || 'Père' },
    { label: 'Tél du Parent:', value: data.guardianPhone || '-' },
  ];

  let fy = oy + 23.5;
  for (const f of fields) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.3);
    doc.setTextColor(15, 15, 15);
    doc.text(f.label, ox + 3, fy);
    const labelW = doc.getTextWidth(f.label);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(f.color ?? [15, 15, 15]));
    doc.text(f.value, ox + 3 + labelW + 1, fy, { maxWidth: CARD_W - 34 - labelW });
    fy += 3.8;
  }

  // ── Photo (droite) ──
  const photoX = ox + CARD_W - 31;
  const photoY = oy + 21;
  const photoW = 27;
  const photoH = 30;
  doc.setFillColor(255, 255, 255);
  doc.rect(photoX - 0.7, photoY - 0.7, photoW + 1.4, photoH + 1.4, 'F');
  if (data.student.photo) {
    try {
      doc.addImage(data.student.photo, 'PNG', photoX, photoY, photoW, photoH);
    } catch {
      drawPhotoBox(doc, photoX, photoY, photoW, photoH);
    }
  } else {
    drawPhotoBox(doc, photoX, photoY, photoW, photoH);
  }
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.4);
  doc.rect(photoX - 0.7, photoY - 0.7, photoW + 1.4, photoH + 1.4, 'S');

  // Année scolaire discrète en bas de photo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(20, 20, 20);
  doc.text(data.academicYear, photoX + photoW / 2, photoY + photoH + 2, { align: 'center' });
}

function drawIdentiteVerso(doc: jsPDF, data: CardData, ox: number, oy: number): void {
  const theme = identiteTheme(data);
  const custom = data.customization ?? {};
  drawIdentiteBackground(doc, ox, oy, theme);

  // ── Direction : titre + téléphones ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 15, 15);
  doc.text(custom.directorTitle || 'Le Directeur', ox + 4, oy + 7);
  doc.setFontSize(7.5);
  doc.text(custom.directorPhones || data.school.phone || '', ox + 4, oy + 12.5, { maxWidth: 50 });

  // ── Logo à droite ──
  if (data.school.logo) {
    try {
      doc.addImage(data.school.logo, 'PNG', ox + CARD_W - 22, oy + 3, 16, 16);
    } catch { /* skip */ }
  }

  // ── Cachet / signature à gauche ──
  if (data.school.stamp) {
    try {
      doc.addImage(data.school.stamp, 'PNG', ox + 6, oy + 15, 15, 15);
    } catch { /* skip */ }
  } else {
    doc.setDrawColor(120, 60, 140);
    doc.setLineWidth(0.3);
    doc.circle(ox + 13, oy + 22, 7, 'S');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(4.5);
    doc.setTextColor(120, 60, 140);
    doc.text('Cachet & signature', ox + 13, oy + 31, { align: 'center' });
  }

  // ── Type d'établissement ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(theme.title);
  doc.text(custom.schoolTypeLabel || 'Collège', ox + CARD_W / 2, oy + 22, { align: 'center' });

  // ── Année scolaire ──
  doc.setFontSize(10);
  doc.setTextColor(theme.accent);
  doc.text(`Année Scolaire: ${data.academicYear}`, ox + CARD_W / 2, oy + 29.5, { align: 'center' });

  // ── Adresse / BP ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 15, 15);
  const quartier = custom.quartier ?? data.school.address ?? '';
  doc.text(quartier, ox + CARD_W / 2, oy + 35.5, { align: 'center', maxWidth: CARD_W - 20 });
  if (custom.bp) {
    doc.text(`BP:${custom.bp}`, ox + CARD_W / 2, oy + 40, { align: 'center' });
  }

  // ── Mention de validité (FR + AR optionnel) ──
  const validityFr = custom.validityFr ??
    "Cette carte signée et cachetée est valable pour une Année scolaire et ne peut être utilisée que par l'élève.";
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.2);
  doc.setTextColor(20, 20, 20);
  doc.text(validityFr, ox + CARD_W / 2, oy + CARD_H - 9.5, {
    align: 'center',
    maxWidth: CARD_W - 10,
  });

  if (custom.validityAr) {
    const arPng = complexTextToDataUrl(custom.validityAr, 22, '#111111', 'bold');
    if (arPng) {
      try {
        const w = CARD_W - 14;
        const h = 3.6;
        doc.addImage(arPng, 'PNG', ox + 7, oy + CARD_H - 5.2, w, h);
      } catch { /* skip */ }
    }
  }
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16) || 0,
    parseInt(h.substring(2, 4), 16) || 0,
    parseInt(h.substring(4, 6), 16) || 0,
  ];
}

// ── 1. MODERNE MODEL ────────────────────────────────────────────────────────

function drawModernCard(
  doc: jsPDF,
  data: CardData,
  ox: number,
  oy: number,
  qrDataUrl: string
): void {
  // Card background
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(ox, oy, CARD_W, CARD_H, 2, 2, 'F');

  // Top header bar (Navy)
  doc.setFillColor(27, 42, 74);
  doc.roundedRect(ox, oy, CARD_W, 14, 2, 2, 'F');
  doc.rect(ox, oy + 10, CARD_W, 4, 'F');

  // Accent line (Emerald green)
  doc.setFillColor(16, 185, 129);
  doc.rect(ox, oy + 14, CARD_W, 1.2, 'F');

  // School Logo
  if (data.school.logo) {
    try {
      doc.addImage(data.school.logo, 'PNG', ox + 2.5, oy + 1.5, 11, 11);
    } catch { /* skip */ }
  }

  // School Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const nameX = data.school.logo ? ox + 15 : ox + CARD_W / 2;
  const nameAlign: 'left' | 'center' = data.school.logo ? 'left' : 'center';
  doc.text(data.school.name.toUpperCase(), nameX, oy + 6, { align: nameAlign });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(209, 213, 219);
  doc.text('CARTE D\'IDENTITÉ SCOLAIRE', nameX, oy + 10.5, { align: nameAlign });

  // Photo
  const photoX = ox + 3;
  const photoY = oy + 17;
  const photoW = 22;
  const photoH = 26;

  if (data.student.photo) {
    try {
      doc.addImage(data.student.photo, 'PNG', photoX, photoY, photoW, photoH);
    } catch {
      drawPhotoBox(doc, photoX, photoY, photoW, photoH);
    }
  } else {
    drawPhotoBox(doc, photoX, photoY, photoW, photoH);
  }

  // Student Info
  const infoX = ox + 28;
  let curY = oy + 19.5;

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('NOM & PRÉNOM', infoX, curY);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(`${data.student.lastName.toUpperCase()} ${data.student.firstName}`, infoX, curY + 3.2);

  curY += 7.5;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('CLASSE', infoX, curY);

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(data.student.class, infoX, curY + 3.2);

  curY += 7.5;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('MATRICULE', infoX, curY);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text(data.student.matricule, infoX, curY + 3.2);

  // QR code
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', ox + CARD_W - 19, oy + 17, 16, 16);
    } catch { /* skip */ }
  }

  // Footer bar
  doc.setFillColor(241, 245, 249);
  doc.rect(ox, oy + CARD_H - 7, CARD_W, 7, 'F');

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(5.5);
  doc.text(`Année Scolaire : ${data.academicYear}`, ox + 4, oy + CARD_H - 2.5);

  if (data.school.stamp) {
    try {
      doc.addImage(data.school.stamp, 'PNG', ox + CARD_W - 13, oy + CARD_H - 12, 10, 10);
    } catch { /* skip */ }
  }

  // Border
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(ox, oy, CARD_W, CARD_H, 2, 2, 'S');
}

// ── 2. CLASSIQUE MODEL ──────────────────────────────────────────────────────

function drawClassicCard(
  doc: jsPDF,
  data: CardData,
  ox: number,
  oy: number,
  qrDataUrl: string
): void {
  // Card background
  doc.setFillColor(254, 254, 252);
  doc.rect(ox, oy, CARD_W, CARD_H, 'F');

  // Double classic border
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.6);
  doc.rect(ox + 1.2, oy + 1.2, CARD_W - 2.4, CARD_H - 2.4, 'S');
  doc.setLineWidth(0.2);
  doc.rect(ox + 2, oy + 2, CARD_W - 4, CARD_H - 4, 'S');

  // Header banner
  doc.setFillColor(30, 41, 59);
  doc.rect(ox + 2.5, oy + 2.5, CARD_W - 5, 11, 'F');

  // School name centered
  doc.setTextColor(255, 255, 255);
  doc.setFont('times', 'bold');
  doc.setFontSize(7.5);
  doc.text(data.school.name.toUpperCase(), ox + CARD_W / 2, oy + 6.5, { align: 'center' });

  doc.setFont('times', 'italic');
  doc.setFontSize(5);
  doc.setTextColor(245, 158, 11);
  doc.text('CARTE D\'ÉLÈVE OFFICIELLE', ox + CARD_W / 2, oy + 10.5, { align: 'center' });

  // Photo left
  const photoX = ox + 4.5;
  const photoY = oy + 15.5;
  const photoW = 20;
  const photoH = 24;

  if (data.student.photo) {
    try {
      doc.addImage(data.student.photo, 'PNG', photoX, photoY, photoW, photoH);
    } catch {
      drawPhotoBox(doc, photoX, photoY, photoW, photoH);
    }
  } else {
    drawPhotoBox(doc, photoX, photoY, photoW, photoH);
  }

  // Info center
  const infoX = ox + 27;
  let curY = oy + 18;

  doc.setTextColor(30, 41, 59);
  doc.setFont('times', 'bold');
  doc.setFontSize(6);
  doc.text('Nom :', infoX, curY);
  doc.setFont('helvetica', 'normal');
  doc.text(data.student.lastName.toUpperCase(), infoX + 9, curY);

  curY += 5;
  doc.setFont('times', 'bold');
  doc.text('Prénom :', infoX, curY);
  doc.setFont('helvetica', 'normal');
  doc.text(data.student.firstName, infoX + 11, curY);

  curY += 5;
  doc.setFont('times', 'bold');
  doc.text('Classe :', infoX, curY);
  doc.setFont('helvetica', 'bold');
  doc.text(data.student.class, infoX + 10, curY);

  curY += 5;
  doc.setFont('times', 'bold');
  doc.text('Matricule :', infoX, curY);
  doc.setFont('helvetica', 'normal');
  doc.text(data.student.matricule, infoX + 13, curY);

  // QR right
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', ox + CARD_W - 18.5, oy + 15.5, 14, 14);
    } catch { /* skip */ }
  }

  // Footer academic year
  doc.setFont('times', 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(180, 83, 9);
  doc.text(`Année Académique : ${data.academicYear}`, ox + CARD_W / 2, oy + CARD_H - 4.5, { align: 'center' });
}

// ── 3. ÉLÉGANT MODEL ────────────────────────────────────────────────────────

function drawElegantCard(
  doc: jsPDF,
  data: CardData,
  ox: number,
  oy: number,
  qrDataUrl: string
): void {
  // Background
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(ox, oy, CARD_W, CARD_H, 2, 2, 'F');

  // Left vertical accent bar
  doc.setFillColor(20, 30, 55);
  doc.roundedRect(ox, oy, 25, CARD_H, 2, 2, 'F');
  doc.rect(ox + 20, oy, 5, CARD_H, 'F');

  // Gold accent vertical strip
  doc.setFillColor(217, 119, 6);
  doc.rect(ox + 24.5, oy, 1, CARD_H, 'F');

  // Photo inside left bar
  const photoX = ox + 3.5;
  const photoY = oy + 7;
  const photoW = 18;
  const photoH = 22;

  if (data.student.photo) {
    try {
      doc.addImage(data.student.photo, 'PNG', photoX, photoY, photoW, photoH);
    } catch {
      drawPhotoBox(doc, photoX, photoY, photoW, photoH);
    }
  } else {
    drawPhotoBox(doc, photoX, photoY, photoW, photoH);
  }

  // Class badge below photo
  doc.setFillColor(217, 119, 6);
  doc.roundedRect(ox + 3.5, oy + 32, 18, 5, 1, 1, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.text(data.student.class, ox + 12.5, oy + 35.5, { align: 'center' });

  // School name top right
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(data.school.name, ox + 29, oy + 7);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5);
  doc.text('CAMPUS360 · CARTE SCOLAIRE', ox + 29, oy + 10.5);

  // Student info right side
  let curY = oy + 16;

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('ÉLÈVE', ox + 29, curY);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`${data.student.lastName} ${data.student.firstName}`, ox + 29, curY + 3.5);

  curY += 8.5;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('MATRICULE', ox + 29, curY);

  doc.setTextColor(30, 41, 59);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.text(data.student.matricule, ox + 29, curY + 3.5);

  curY += 8.5;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text('ANNÉE SCOLAIRE', ox + 29, curY);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.text(data.academicYear, ox + 29, curY + 3.2);

  // QR bottom right
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', ox + CARD_W - 17, oy + CARD_H - 17, 14, 14);
    } catch { /* skip */ }
  }

  // Outer border
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(ox, oy, CARD_W, CARD_H, 2, 2, 'S');
}

function drawPhotoBox(doc: jsPDF, x: number, y: number, w: number, h: number): void {
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.rect(x, y, w, h, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  doc.text('PHOTO', x + w / 2, y + h / 2, { align: 'center' });
}

// ── Exports ──────────────────────────────────────────────────────────────────

/**
 * Generate a single card as standalone PDF (85.6mm x 53.98mm)
 */
export async function generateAccessCardPdf(data: CardData): Promise<Buffer | null> {
  try {
    const doc = new jsPDF({
      unit: 'mm',
      format: [CARD_W, CARD_H],
      orientation: 'landscape',
    });

    if ((data.model || 'moderne') === 'identite') {
      drawIdentiteRecto(doc, data, 0, 0);
      doc.addPage();
      drawIdentiteVerso(doc, data, 0, 0);
    } else {
      await drawCardOnDoc(doc, data, 0, 0, data.model || 'moderne');
    }

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Card Generator] Error:', error);
    return null;
  }
}

const CARDS_PER_PAGE = 8;

/** Position dans la grille A4 (2 colonnes x 4 lignes). */
function batchCardPosition(index: number): { posX: number; posY: number } {
  const marginX = 14;
  const marginY = 12;
  const gapX = 10;
  const gapY = 8;
  const pageIndex = index % CARDS_PER_PAGE;
  const col = pageIndex % 2;
  const row = Math.floor(pageIndex / 2);
  return {
    posX: marginX + col * (CARD_W + gapX),
    posY: marginY + row * (CARD_H + gapY),
  };
}

export async function generateBatchCardsPdf(
  cardsData: CardData[],
  model: CardModel = 'moderne'
): Promise<Buffer | null> {
  try {
    const doc = new jsPDF({
      unit: 'mm',
      format: 'a4',
      orientation: 'portrait',
    });

    if (model === 'identite') {
      // Page(s) rectos, puis pages versos aux mêmes positions (impression recto-verso alignée)
      for (let i = 0; i < cardsData.length; i++) {
        if (i > 0 && i % CARDS_PER_PAGE === 0) doc.addPage();
        const { posX, posY } = batchCardPosition(i);
        drawIdentiteRecto(doc, cardsData[i], posX, posY);
      }
      const versoPages = Math.ceil(cardsData.length / CARDS_PER_PAGE);
      for (let p = 0; p < versoPages; p++) {
        doc.addPage();
        const start = p * CARDS_PER_PAGE;
        const end = Math.min(start + CARDS_PER_PAGE, cardsData.length);
        for (let i = start; i < end; i++) {
          const { posX, posY } = batchCardPosition(i);
          drawIdentiteVerso(doc, cardsData[i], posX, posY);
        }
      }
    } else {
      for (let i = 0; i < cardsData.length; i++) {
        if (i > 0 && i % CARDS_PER_PAGE === 0) {
          doc.addPage();
        }
        const { posX, posY } = batchCardPosition(i);
        await drawCardOnDoc(doc, cardsData[i], posX, posY, model);
      }
    }

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Batch Card Generator] Error:', error);
    return null;
  }
}
