import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import * as pdfjsLib from 'pdfjs-dist';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

window.JsBarcode = JsBarcode;
window.QRCode = QRCode;
window.jspdf = { jsPDF };
window.pdfjsLib = pdfjsLib;
