---
title: Team and roles
description: Invite people and decide what each person can do.
section: Teams
order: 6
cover: /images/docs-team.jpg
---

Your account is your team. Invite people by email; they sign in with their own DiceLogin account and accept the invitation.

## Roles

| Role | Can |
|---|---|
| Owner | Everything, including billing. This is you. |
| Admin | Manage all profiles, groups, proxies, extensions and members (except other admins) |
| Manager | Create, edit and open profiles in their groups |
| Member | Open profiles in their groups |

## Group access

When you invite a Manager or Member, choose the groups they can see. Owners and Admins always see everything.

## Profile limit for a member

To stop one person making too many profiles, open **Edit** on a Manager or Admin in **Team** and set **Profile limit**. They can then make (or copy) only that many profiles in your team. Profiles in the trash don't count, and you as the Owner are never limited by it. Leave the field empty for no limit of their own; your plan's limit still applies to the whole team. The members list shows how many each person has made. Profiles brought back from the trash count too: if that would take someone past their limit, raise it first.

## What a member may do

In the same **Edit** window, **They may** has two switches for a Manager or Admin:

- **Delete profiles**: moving profiles to the trash, and (for an Admin) emptying it.
- **Export profiles and cookies**: exporting profiles to a file, exporting or copying cookies, and sending profiles to another DiceLogin account.

Both are on for a new member. Turn one off and the buttons disappear for them, and DiceLogin refuses the action if they try another way. An Admin can't give a Manager something they haven't been given themselves. Proxy passwords can't be hidden from a member: the app needs them to open the profiles.

## Allowed IP addresses

To let members work only from your office or VPN, add its addresses under **Team → Allowed IP addresses**: one address (`203.0.113.7`) or a range (`203.0.113.0/24`) per line. **Add my IP** adds the address you're on now. From anywhere else, members can't open or see the team's profiles, and the app switches them back to their own workspace with a message saying why. Leave the list empty to allow every address.

Only the Owner can change this list, and the Owner is never blocked by it.

## Working in more than one team

If you've been invited to other teams, switch between them with the team switcher. Each team has its own profiles, and your role can be different in each.

## Profile locks

An open profile is locked to the person who opened it. Others see who is using it. If a computer was turned off without closing DiceLogin, the lock clears by itself after about a minute and a half.

## Profile PIN

Owners, Admins and Managers can protect a profile with a 4 to 8 digit PIN: in the Profiles list, open the profile's **⋯** menu and choose **Protect with PIN**. Then anyone who opens the profile, exports it, duplicates it or reads its cookies must type the PIN first — on every computer. A correct PIN is remembered for 8 hours in that app. After 5 wrong PINs that person must wait 15 minutes.

A Manager needs the current PIN to change or remove it. The team **Owner** and **Admins** can change or remove a PIN without knowing it, so a forgotten PIN is never a dead end.

The PIN decides who may open a profile. It does not encrypt the profile's data.

## Usage

Owners and Admins see **Account → Usage**: how long profiles were open each day, the most-used profiles, and who opened them, for the last 7, 30 or 90 days. **CSV** downloads every session (profile, person, computer, opened, closed, minutes).

## Audit log

Owners and Admins can see who created, opened, changed or deleted what — and when — on the **Audit log** page.
