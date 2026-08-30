import { jsPDF } from 'jspdf';

// ── Types ────────────────────────────────────────────────────────────────────

export interface CardData {
  school: {
    name: string;
    logo?: string;
    stamp?: string;
  };
  student: {
    lastName: string;
    firstName: string;
    class: string;
    matricule: string;
    photo?: string;
  };
  academicYear: string;
}

// ── Constants (credit card size: ISO/IEC 7810 ID-1) ─────────────────────────

const CARD_W = 85.6;
const CARD_H = 53.98;
const NAVY = '#1B2A4A';
const GRAY = '#333333';
const LIGHT_GRAY = '#999999';
const HEADER_H = 15;
const PADDING = 3;

// ── Helpers ──────────────────────────────────────────────────────────────────

function hexToRGB(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ];
}

function setTextColor(doc: jsPDF, color: string): void {
  const [r, g, b] = hexToRGB(color);
  doc.setTextColor(r, g, b);
}

function setDrawColor(doc: jsPDF, color: string): void {
  const [r, g, b] = hexToRGB(color);
  doc.setDrawColor(r, g, b);
}

function setFillColor(doc: jsPDF, color: string): void {
  const [r, g, b] = hexToRGB(color);
  doc.setFillColor(r, g, b);
}

// ── Main Generator ───────────────────────────────────────────────────────────

export async function generateAccessCardPdf(data: CardData): Promise<Buffer | null> {
  try {
    // Use a custom page size matching the card dimensions
    const doc = new jsPDF({
      unit: 'mm',
      format: [CARD_W, CARD_H],
      orientation: 'landscape',
    });

    // Remove default margins by not using auto-paging
    const [nr, ng, nb] = hexToRGB(NAVY);

    // ── 1. NAVY HEADER BAR (top 15mm) ─────────────────────────────────────

    setFillColor(doc, NAVY);
    doc.rect(0, 0, CARD_W, HEADER_H, 'F');

    // School logo (left side of header)
    if (data.school.logo) {
      try {
        doc.addImage(data.school.logo, 'PNG', PADDING, 1.5, 12, 12);
      } catch {
        // logo failed – skip
      }
    }

    // School name (right of logo or centered, white text)
    setTextColor(doc, '#FFFFFF');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const nameX = data.school.logo ? PADDING + 15 : CARD_W / 2;
    const nameAlign: 'left' | 'center' = data.school.logo ? 'left' : 'center';
    doc.text(data.school.name, nameX, HEADER_H / 2 + 1.5, { align: nameAlign });

    // ── 2. BODY – below header ─────────────────────────────────────────────

    const bodyTop = HEADER_H + 2;
    const bodyLeft = PADDING;
    const photoSize = 25; // mm square
    const photoHeight = 30; // mm tall (slightly taller than wide for portrait)

    // Student photo placeholder (left column)
    const photoX = bodyLeft;
    const photoY = bodyTop;

    if (data.student.photo) {
      try {
        doc.addImage(data.student.photo, 'PNG', photoX, photoY, photoSize, photoHeight);
      } catch {
        drawPhotoPlaceholder(doc, photoX, photoY, photoSize, photoHeight);
      }
    } else {
      drawPhotoPlaceholder(doc, photoX, photoY, photoSize, photoHeight);
    }

    // ── 3. STUDENT INFO (right of photo) ───────────────────────────────────

    const infoX = photoX + photoSize + 4;
    const infoY = bodyTop + 1;
    const lineH = 4.5;

    setTextColor(doc, NAVY);

    // Last name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Nom', infoX, infoY, { align: 'left' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(data.student.lastName, infoX, infoY + 3.5, { align: 'left' });

    // First name
    let cy = infoY + 3.5 + lineH;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Prenom', infoX, cy, { align: 'left' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(data.student.firstName, infoX, cy + 3.5, { align: 'left' });

    // Class
    cy += 3.5 + lineH;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Classe', infoX, cy, { align: 'left' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(data.student.class, infoX, cy + 3.5, { align: 'left' });

    // Matricule
    cy += 3.5 + lineH;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('Matricule', infoX, cy, { align: 'left' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(data.student.matricule, infoX, cy + 3.5, { align: 'left' });

    // ── 4. BOTTOM BAR ─────────────────────────────────────────────────────

    const bottomY = CARD_H - 10;

    // Thin separator
    setDrawColor(doc, '#DDDDDD');
    doc.setLineWidth(0.2);
    doc.line(bodyLeft, bottomY - 1, CARD_W - PADDING, bottomY - 1);

    // Academic year (left)
    setTextColor(doc, LIGHT_GRAY);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6);
    doc.text(data.academicYear, bodyLeft, bottomY + 1, { align: 'left' });

    // QR code placeholder (center-right)
    const qrSize = 8;
    const qrX = CARD_W - PADDING - qrSize - (data.school.stamp ? 15 : 0);
    const qrY = bottomY - 2;
    drawQRPlaceholder(doc, qrX, qrY, qrSize);

    // Stamp (far right) – small
    if (data.school.stamp) {
      try {
        doc.addImage(data.school.stamp, 'PNG', CARD_W - PADDING - 14, bottomY - 6, 14, 14);
      } catch {
        // stamp failed – skip
      }
    }

    // Outer border (rounded corners approximated with rect)
    setDrawColor(doc, NAVY);
    doc.setLineWidth(0.5);
    doc.rect(0, 0, CARD_W, CARD_H, 'S');

    // ── Output ─────────────────────────────────────────────────────────────

    const arrayBuffer = doc.output('arraybuffer');
    return Buffer.from(arrayBuffer);
  } catch (error) {
    console.error('[Access Card Generator] Failed to generate card PDF:', error);
    return null;
  }
}

// ── Placeholders ──────────────────────────────────────────────────────────────

function drawPhotoPlaceholder(doc: jsPDF, x: number, y: number, w: number, h: number): void {
  doc.setDrawColor('#CCCCCC');
  doc.setFillColor('#F5F5F5');
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD'); // filled + stroke

  // Person icon hint – simple text placeholder
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(16);
  doc.setTextColor('#BBBBBB');
  doc.text('👤', x + w / 2, y + h / 2 + 3, { align: 'center' });
}

function drawQRPlaceholder(doc: jsPDF, x: number, y: number, size: number): void {
  doc.setDrawColor('#CCCCCC');
  doc.setFillColor('#F5F5F5');
  doc.setLineWidth(0.2);
  doc.rect(x, y, size, size, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5);
  doc.setTextColor('#BBBBBB');
  doc.text('QR', x + size / 2, y + size / 2 + 1, { align: 'center' });
}
