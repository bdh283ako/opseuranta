---
trigger: always_on
---

# Ehdoton julkaisusääntö: Kaikki koodi GitHub-putken kautta

1. **Ei suoraa CLI-deployta (`git push scalingo` kielletty):** Kaikki koodimuutokset viedään tuotantoon yksinomaan GitHubin kautta (`git push origin main` → Scalingon GitHub-integraatio / Auto-Deploy).
2. **Ei paikallista `scalingo`-remotea:** Älä luo tai käytä paikallista `scalingo`-Git-remotea suoraan puskemiseen.
3. **Tietosuoja ennen jokaista pushia:** Varmista ennen `git push origin main` -komentoa, että `.env.local`, `RAW/`, kirjausdata ja esitysdata pysyvät pois GitHubista.
