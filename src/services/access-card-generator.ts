import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

// ── Types ────────────────────────────────────────────────────────────────────

export type CardModel = 'moderne' | 'classique' | 'elegant';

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
  } else {
    drawModernCard(doc, data, ox, oy, qrDataUrl);
  }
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

    await drawCardOnDoc(doc, data, 0, 0, data.model || 'moderne');

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Card Generator] Error:', error);
    return null;
  }
}

/**
 * Generate multiple cards arranged on A4 pages (8 cards per page: 2 columns x 4 rows)
 */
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

    const marginX = 14;
    const marginY = 12;
    const gapX = 10;
    const gapY = 8;
    const cardsPerPage = 8;

    for (let i = 0; i < cardsData.length; i++) {
      if (i > 0 && i % cardsPerPage === 0) {
        doc.addPage();
      }

      const pageIndex = i % cardsPerPage;
      const col = pageIndex % 2;
      const row = Math.floor(pageIndex / 2);

      const posX = marginX + col * (CARD_W + gapX);
      const posY = marginY + row * (CARD_H + gapY);

      await drawCardOnDoc(doc, cardsData[i], posX, posY, model);
    }

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Batch Card Generator] Error:', error);
    return null;
  }
}
