import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

interface ValidationError {
  file: string;
  path: string;
  message: string;
}

const DATA_DIR = resolve(process.cwd(), 'src', 'data');
const VALID_TYPES = new Set(['fill_blank', 'choice', 'reorder', 'transform']);
const FORBIDDEN_SEQUENCES: Array<{ label: string; regex: RegExp }> = [
  { label: 'ligature cassée "fi "', regex: /fi / },
  { label: 'ligature cassée "fl "', regex: /fl / },
  { label: 'ligature cassée "ff "', regex: /ff / },
  { label: 'caractère cassé "Œ"', regex: /Œ/ },
  { label: 'caractère de remplacement UTF-8', regex: /\uFFFD/ },
  { label: 'césure invisible (soft hyphen)', regex: /\u00AD/ },
  { label: 'caractère de contrôle illégal', regex: /[\x00-\x08\x0B\x0C\x0E-\x1F]/ },
];

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function checkTextClean(
  value: string,
  file: string,
  path: string,
  errors: ValidationError[]
): void {
  for (const rule of FORBIDDEN_SEQUENCES) {
    if (rule.regex.test(value)) {
      errors.push({
        file,
        path,
        message: `Texte suspect détecté (${rule.label}) : "${value}"`,
      });
    }
  }
}

function validateStringField(
  obj: Record<string, unknown>,
  field: string,
  file: string,
  path: string,
  errors: ValidationError[],
  required = true
): void {
  const val = obj[field];
  if (val === undefined) {
    if (required) {
      errors.push({ file, path: `${path}.${field}`, message: 'Champ requis manquant.' });
    }
    return;
  }
  if (!isNonEmptyString(val)) {
    errors.push({ file, path: `${path}.${field}`, message: 'Doit être une chaîne non vide.' });
    return;
  }
  checkTextClean(val, file, `${path}.${field}`, errors);
}

function validateChapterFile(file: string, content: string): ValidationError[] {
  const errors: ValidationError[] = [];

  if (content.includes('\uFFFD')) {
    errors.push({ file, path: '$', message: 'Encodage UTF-8 invalide (caractère \\uFFFD).' });
  }

  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch (err) {
    errors.push({
      file,
      path: '$',
      message: `JSON invalide : ${err instanceof Error ? err.message : String(err)}`,
    });
    return errors;
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    errors.push({ file, path: '$', message: 'La racine doit être un objet JSON.' });
    return errors;
  }

  const chapter = data as Record<string, unknown>;
  validateStringField(chapter, 'bookId', file, '$', errors);
  validateStringField(chapter, 'bookTitle', file, '$', errors);
  validateStringField(chapter, 'chapterId', file, '$', errors);
  validateStringField(chapter, 'title', file, '$', errors);

  if (typeof chapter.verifiedByHuman !== 'boolean') {
    errors.push({
      file,
      path: '$.verifiedByHuman',
      message: 'Doit être un booléen.',
    });
  }

  if (!Array.isArray(chapter.exercises) || chapter.exercises.length === 0) {
    errors.push({
      file,
      path: '$.exercises',
      message: 'Doit être un tableau non vide d’exercices.',
    });
    return errors;
  }

  const seenExIds = new Set<string>();

  chapter.exercises.forEach((rawEx, exIdx) => {
    const exPath = `$.exercises[${exIdx}]`;
    if (typeof rawEx !== 'object' || rawEx === null || Array.isArray(rawEx)) {
      errors.push({ file, path: exPath, message: 'Exercice doit être un objet.' });
      return;
    }
    const ex = rawEx as Record<string, unknown>;
    validateStringField(ex, 'id', file, exPath, errors);
    if (isNonEmptyString(ex.id)) {
      if (seenExIds.has(ex.id)) {
        errors.push({ file, path: `${exPath}.id`, message: `ID d'exercice dupliqué : ${ex.id}` });
      }
      seenExIds.add(ex.id);
    }
    validateStringField(ex, 'title', file, exPath, errors);
    validateStringField(ex, 'instruction', file, exPath, errors);
    validateStringField(ex, 'grammarTip', file, exPath, errors, false);

    if (ex.wordBank !== undefined) {
      if (!Array.isArray(ex.wordBank) || ex.wordBank.some((w) => !isNonEmptyString(w))) {
        errors.push({
          file,
          path: `${exPath}.wordBank`,
          message: 'wordBank doit être un tableau de chaînes non vides.',
        });
      } else {
        ex.wordBank.forEach((w, wi) =>
          checkTextClean(w as string, file, `${exPath}.wordBank[${wi}]`, errors)
        );
      }
    }

    const type = ex.type;
    if (typeof type !== 'string' || !VALID_TYPES.has(type)) {
      errors.push({
        file,
        path: `${exPath}.type`,
        message: `Type invalide : ${String(type)}. Attendu : fill_blank | choice | reorder | transform.`,
      });
      return;
    }

    if (!Array.isArray(ex.items) || ex.items.length === 0) {
      errors.push({
        file,
        path: `${exPath}.items`,
        message: 'items doit être un tableau non vide.',
      });
      return;
    }

    const seenItemIds = new Set<string>();

    ex.items.forEach((rawItem, itemIdx) => {
      const itemPath = `${exPath}.items[${itemIdx}]`;
      if (typeof rawItem !== 'object' || rawItem === null || Array.isArray(rawItem)) {
        errors.push({ file, path: itemPath, message: 'Item doit être un objet.' });
        return;
      }
      const item = rawItem as Record<string, unknown>;
      validateStringField(item, 'id', file, itemPath, errors);
      if (isNonEmptyString(item.id)) {
        if (seenItemIds.has(item.id)) {
          errors.push({
            file,
            path: `${itemPath}.id`,
            message: `ID d'item dupliqué : ${item.id}`,
          });
        }
        seenItemIds.add(item.id);
      }
      validateStringField(item, 'prompt', file, itemPath, errors);
      validateStringField(item, 'explanation', file, itemPath, errors);
      validateStringField(item, 'hint', file, itemPath, errors, false);

      const prompt = typeof item.prompt === 'string' ? item.prompt : '';

      if (type === 'fill_blank') {
        const blankCount = (prompt.match(/___/g) ?? []).length;
        if (blankCount === 0) {
          errors.push({
            file,
            path: `${itemPath}.prompt`,
            message: 'Un item fill_blank doit contenir au moins un trou "___".',
          });
        }
        if (!Array.isArray(item.acceptedAnswers)) {
          errors.push({
            file,
            path: `${itemPath}.acceptedAnswers`,
            message: 'Pour fill_blank, acceptedAnswers doit être un tableau 2D (string[][]).',
          });
        } else {
          if (item.acceptedAnswers.length !== blankCount) {
            errors.push({
              file,
              path: `${itemPath}.acceptedAnswers`,
              message: `Nombre de trous (${blankCount}) != nombre d'entrées acceptedAnswers (${item.acceptedAnswers.length}).`,
            });
          }
          item.acceptedAnswers.forEach((slot, slotIdx) => {
            if (!Array.isArray(slot) || slot.length === 0) {
              errors.push({
                file,
                path: `${itemPath}.acceptedAnswers[${slotIdx}]`,
                message: 'Chaque trou doit avoir un tableau non vide de variantes.',
              });
              return;
            }
            slot.forEach((ans, ansIdx) => {
              if (!isNonEmptyString(ans)) {
                errors.push({
                  file,
                  path: `${itemPath}.acceptedAnswers[${slotIdx}][${ansIdx}]`,
                  message: 'Réponse vide interdite.',
                });
              } else {
                checkTextClean(
                  ans,
                  file,
                  `${itemPath}.acceptedAnswers[${slotIdx}][${ansIdx}]`,
                  errors
                );
              }
            });
          });
        }
      } else {
        if (!Array.isArray(item.acceptedAnswers) || item.acceptedAnswers.length === 0) {
          errors.push({
            file,
            path: `${itemPath}.acceptedAnswers`,
            message: 'acceptedAnswers doit être un tableau non vide (string[]).',
          });
        } else {
          item.acceptedAnswers.forEach((ans, ansIdx) => {
            if (!isNonEmptyString(ans)) {
              errors.push({
                file,
                path: `${itemPath}.acceptedAnswers[${ansIdx}]`,
                message: 'Réponse vide interdite.',
              });
            } else {
              checkTextClean(ans, file, `${itemPath}.acceptedAnswers[${ansIdx}]`, errors);
            }
          });
        }

        if (type === 'choice') {
          if (!Array.isArray(item.choices) || item.choices.length < 2) {
            errors.push({
              file,
              path: `${itemPath}.choices`,
              message: 'Un QCM doit proposer au moins 2 choix.',
            });
          } else {
            item.choices.forEach((c, ci) => {
              if (!isNonEmptyString(c)) {
                errors.push({
                  file,
                  path: `${itemPath}.choices[${ci}]`,
                  message: 'Choix vide interdit.',
                });
              } else {
                checkTextClean(c, file, `${itemPath}.choices[${ci}]`, errors);
              }
            });
            if (Array.isArray(item.acceptedAnswers)) {
              for (const ans of item.acceptedAnswers) {
                if (typeof ans === 'string' && !item.choices.includes(ans)) {
                  errors.push({
                    file,
                    path: `${itemPath}.acceptedAnswers`,
                    message: `La réponse acceptée "${ans}" n'apparaît pas dans choices.`,
                  });
                }
              }
            }
          }
        }

        if (type === 'reorder') {
          if (!Array.isArray(item.tokens) || item.tokens.length < 2) {
            errors.push({
              file,
              path: `${itemPath}.tokens`,
              message: 'Un item reorder doit avoir au moins 2 tokens.',
            });
          } else {
            item.tokens.forEach((t, ti) => {
              if (!isNonEmptyString(t)) {
                errors.push({
                  file,
                  path: `${itemPath}.tokens[${ti}]`,
                  message: 'Token vide interdit.',
                });
              } else {
                checkTextClean(t, file, `${itemPath}.tokens[${ti}]`, errors);
              }
            });
          }
        }
      }
    });
  });

  return errors;
}

function main(): void {
  const files = readdirSync(DATA_DIR).filter((f) => f.endsWith('.json'));
  if (files.length === 0) {
    console.error(`Aucun fichier JSON trouvé dans ${DATA_DIR}`);
    process.exit(1);
  }

  let totalErrors = 0;
  let totalItems = 0;

  for (const file of files) {
    const fullPath = join(DATA_DIR, file);
    const content = readFileSync(fullPath, 'utf-8');
    const errors = validateChapterFile(file, content);

    if (errors.length > 0) {
      totalErrors += errors.length;
      console.error(`\n[ERREUR] ${file} (${errors.length} problème(s)) :`);
      for (const err of errors) {
        console.error(`  - ${err.path}: ${err.message}`);
      }
    } else {
      const parsed = JSON.parse(content) as { exercises: Array<{ items: unknown[] }> };
      const count = parsed.exercises.reduce((acc, e) => acc + e.items.length, 0);
      totalItems += count;
      console.log(
        `[OK] ${file} — ${parsed.exercises.length} exercices, ${count} items valides.`
      );
    }
  }

  if (totalErrors > 0) {
    console.error(`\nValidation échouée : ${totalErrors} erreur(s).`);
    process.exit(1);
  }

  console.log(`\nValidation réussie : ${files.length} fichier(s), ${totalItems} items au total.`);
}

main();
