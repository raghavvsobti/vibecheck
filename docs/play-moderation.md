# VibeCheck moderation and child safety — owner setup
Do not submit the Play certification until this procedure is operational, tested, and assigned to a responsible person.

Public designated safety contact approved by owner: raghavvsobtii@gmail.com. Site: landing/community.html. Make sure that mailbox is monitored daily and routing allows urgent child safety concerns to be escalated promptly.

Reports are private in `private.community_reports`. Authenticated users cannot read the queue. Use a restricted administrator connection to inspect the queue, never expose a service-role key in the client:
```sql
select id, target_kind, target_id, reported_user_id, reason, details, created_at, status
from private.community_reports
where status in ('pending','reviewing')
order by case when reason='Child safety concern' then 0 else 1 end, created_at;
```
Record review outcome, resolution and timestamp. Investigate promptly, preserve only necessary evidence securely, remove abusive content, suspend/terminate offending accounts when appropriate, and provide an appeal channel. For suspected child exploitation, do not redistribute the material; restrict access, escalate to the designated contact, act promptly to address it and comply with applicable lawful reporting/preservation obligations in each relevant jurisdiction. Review legal reporting procedures before launch. Set up actual alerts, coverage, response tracking and backup contact. Confirm the user-facing buttons work and report IDs arrive in a staging queue. Do not assert that volunteer moderation or this document alone satisfies Play policy.

## Teen launch
Owner wants teens and adults; proposed 13+, subject to regional minimum age and parental consent law. Do not target under 13. Before production: verify the drafted neutral age screen before account creation, immutable account age band, teen private-profile enforcement and adult-only current-location sharing. Add and test further age-specific content safeguards, friend-only messaging, restrictions on venue sharing for teen accounts, and controls that cannot be circumvented by direct API requests. Verify shared-device/account switching, youth privacy and age-band update procedures; legacy clients will lose live location until consent is recorded. Self-reported ages are not independently verified. Verify age rating and target age bands in Play Console against actual app behavior, and restrict launch countries if needed. Do not treat self-reported age alone as sufficient protection.
