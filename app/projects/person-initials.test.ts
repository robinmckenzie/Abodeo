import { describe, expect, it } from "vitest";

import type { Person } from "./people";
import {
  findInitials,
  findPersonColour,
  personColourCount,
} from "./person-initials";

const named = (id: string, name: string): Person => ({ id, name });

describe("findInitials", () => {
  it("is one letter for one word, in upper case", () => {
    expect(findInitials(named("a", "andy"))).toBe("A");
  });

  it("is the first letters of the first and last words", () => {
    expect(findInitials(named("a", "Margaret Robinson"))).toBe("MR");
    expect(findInitials(named("a", "Ana de la Cruz"))).toBe("AC");
  });

  it("comes from the job title when there is no name", () => {
    expect(
      findInitials({ id: "a", name: "", jobTitle: "Window cleaner" }),
    ).toBe("WC");
  });
});

describe("findPersonColour", () => {
  const sameInitials = Array.from({ length: personColourCount }, (_, index) =>
    named(`person-${index}`, `Ann Brown${index}`),
  );
  const coloursOf = (people: Person[]) =>
    new Map(people.map((person) => [person.id, findPersonColour(people, person)]));

  it("is different for each person with the same initials", () => {
    const colours = [...coloursOf(sameInitials).values()].sort();
    expect(colours).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("does not change when the list is reordered", () => {
    expect(coloursOf([...sameInitials].reverse())).toEqual(
      new Map(coloursOf(sameInitials)),
    );
  });

  it("does not depend on people with other initials", () => {
    const [ann] = sameInitials;
    const others = [named("aaa", "Boris"), named("zzz", "Clement")];
    expect(findPersonColour([...others, ann], ann)).toBe(
      findPersonColour([ann], ann),
    );
  });
});
