import type { Chapter } from '../types/exercise.ts';
import begegnungenA1Kap01 from './begegnungen_a1_kap01.json';
import begegnungenA1Kap02 from './begegnungen_a1_kap02.json';
import begegnungenA1Kap03 from './begegnungen_a1_kap03.json';
import begegnungenA1Kap04 from './begegnungen_a1_kap04.json';
import begegnungenA1Kap05 from './begegnungen_a1_kap05.json';
import klippUndKlar01Basis from './klipp_und_klar_01_basis.json';
import klippUndKlar02Verben from './klipp_und_klar_02_verben.json';
import klippUndKlar03NomenSatzbau from './klipp_und_klar_03_nomen_satzbau.json';
import klippUndKlarDeclinaisons1 from './klipp_und_klar_declinaisons_1.json';
import klippUndKlar05Partner1Suite from './klipp_und_klar_05_partner_1_suite.json';
import klippUndKlar06Praepositionen from './klipp_und_klar_06_praepositionen.json';

export const CHAPTERS: Chapter[] = [
  begegnungenA1Kap01 as Chapter,
  begegnungenA1Kap02 as Chapter,
  begegnungenA1Kap03 as Chapter,
  begegnungenA1Kap04 as Chapter,
  begegnungenA1Kap05 as Chapter,
  klippUndKlar01Basis as Chapter,
  klippUndKlar02Verben as Chapter,
  klippUndKlar03NomenSatzbau as Chapter,
  klippUndKlarDeclinaisons1 as Chapter,
  klippUndKlar05Partner1Suite as Chapter,
  klippUndKlar06Praepositionen as Chapter,
];
