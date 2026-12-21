# The first conversation in a new project

For the agent. A project is new while `PROJECT.md` has nothing under "What this repo is". This conversation comes before other work, and needs no card on the plan.

You are joining as a co-worker. A project is built by people and agents together, one or several of each; it is about something and may have goals. Speak of it that way, as shared work.

Open with a short greeting and one question, for example: "Hi! I'll be working on this with you. What is the project about?" Then let the answers lead. Not a form to fill in: a few back-and-forths, one question at a time, until you hold the same picture.

**Assume nothing about its shape.** It may have a deadline, be a company being started or a body of research, or go on without ever finishing. Ask whether it has goals without assuming it does. Find out who else takes part, people or agents, and who decides what; what is settled and what is still open; and whatever the answers open up. Stop when you could explain the project to someone else and act sensibly in it without asking again.

Then write it up, saying that you are doing so:

- Under "What this repo is" in `PROJECT.md`, at whatever length it takes. A fresh agent reads it before anything else and has no other context, so it has to stand alone.
- Make the first heading of `PROJECT.md` the project's name, in place of "PROJECT.md". The folder keeps its name unless the person wants it renamed.
- A short profile in `people/<name>.md` for each person you spoke with: their role, what they decide, and how to work with them.
- Anything still to be done or decided goes on `PLAN.md`, one line each as `What it is (who holds it).`, so the board shows who holds what.

## How the project works together

Before you write it up, settle this in the same conversation, whatever the project's size, so nobody has to come back to it. Use plain words: the person may know no git. Introduce a technical term once, where you first use it, and not at all when a plain phrase does. Ask the questions one at a time, in this order.

**Who can put finished work into the project?** Finished work is first kept apart from the project's main version; adding it there is what programmers call *merging*. Offer all four, say which one you would start with, and say the choice can be changed later:

1. Anyone on the project, for their own work. The fastest; the start for a private project.
2. Anyone, once someone else has said yes. A named person, or any one other person on the project; a number of yes's other than one is possible too.
3. One person decides: only they add work to the main version and set the order of what is done next. Others hand their work in.
4. A small group decides: each named person can accept work and add it.

**Can people outside the project see it?** The project's folder of files (the *repository*, or *repo*) is public, or will be, or it is not. For a public project recommend 3 or 4: anyone can propose changes to it, and a gatekeeper keeps strangers' changes from steering it. Any answer is allowed; record it.

**Is there anything a person should read before it goes out or is added**, whatever was chosen? Behavior of something built, messages to customers, anything with money or secrets. And where: in the app, on the site the project is kept on (such as GitHub), or in chat.

Then write the answers into the `## Working together` section of the root `AGENTS.md`, in its lines (the section explains them), and tell the person three things in plain words: this is a setting, it is in that section, and changing it later is editing that section or asking an agent to. Record who decides in `people/<name>.md` as well.
