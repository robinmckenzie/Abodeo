// A person's initials and colour, for their circle on a phone (AD #176 Task
// Rows On Phones). Nothing is saved: the colour follows from the people's ids
// and names, so it is the same on every device and wherever the list is shown.
import { describePerson, type Person } from "./people";

// How many colours app.css has, from --person-1.
export const personColourCount = 8;

// The first letters of the first and last words of what the person is called,
// or one letter if it is one word.
export function findInitials(person: Person) {
  const words = describePerson(person).split(" ").filter(Boolean);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // By character, so that one made of two code units is kept whole.
  return ends.map((word) => [...word][0]).join("").toUpperCase();
}

// Which colour the person has, from 0. Those with the same initials are taken
// in order of id, so that reordering the list changes nothing, and each has
// the colour their id gives, or the next that none before them has.
export function findPersonColour(people: readonly Person[], person: Person) {
  const initials = findInitials(person);
  const ids = people
    .filter((other) => findInitials(other) === initials)
    .map(({ id }) => id)
    .sort();
  const taken = new Set<number>();
  for (const id of ids) {
    let colour = hashId(id) % personColourCount;
    while (taken.has(colour) && taken.size < personColourCount) {
      colour = (colour + 1) % personColourCount;
    }
    if (id === person.id) return colour;
    taken.add(colour);
  }
  return hashId(person.id) % personColourCount;
}

function hashId(id: string) {
  let hash = 0;
  for (const character of id) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return hash;
}
