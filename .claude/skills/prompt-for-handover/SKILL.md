---
name: prompt-for-handover
description: Write a short handover prompt for the next session, after recording what it would otherwise miss.
argument-hint: "[what the next session should do and where it stops]"
disable-model-invocation: true
---

First record on the ticket, in a signed comment, anything the next session needs that is not yet
recorded. Then write "Continue <ticket>". Add a line only for something the next session cannot
find in the ticket or the rules.
