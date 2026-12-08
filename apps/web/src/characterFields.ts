import type {Skill} from "@loreforge/contracts";
export const skillLabels:Record<Skill,string>={acrobatics:"Акробатика",animalHandling:"Уход за животными",arcana:"Магия",athletics:"Атлетика",deception:"Обман",history:"История",insight:"Проницательность",intimidation:"Запугивание",investigation:"Расследование",medicine:"Медицина",nature:"Природа",perception:"Внимательность",performance:"Выступление",persuasion:"Убеждение",religion:"Религия",sleightOfHand:"Ловкость рук",stealth:"Скрытность",survival:"Выживание"};
/** Keep the draft intact while typing. Trim only on submit, never split punctuation. */
export function cleanSheetList(entries:readonly string[]):string[]{return entries.map(s=>s.trim()).filter(Boolean)}
