# Product messaging and brand voice · Ürün mesajları ve marka dili

**Internal review only · Ekip içi inceleme**

Open the offline guide in a browser. Use English, Türkçe or EN + TR. Search words or a key such as `decision.pass`. Use the sharing example to see the four combinations without saving anything. A message link opens that decision. The two-language print version includes all the sections regardless of the current filter.

Kılavuzu tarayıcıda çevrimdışı aç. Türkçe, İngilizce veya iki dili birlikte seç. Sözcükle ya da `decision.pass` gibi bir kodla ara. Paylaşım örneğinde iki izni ayrı ayrı değiştir. Seçimler kaydedilmez. Yazdırdığında, araman ne olursa olsun tüm bölümler iki dilde yer alır.

Enrollment is closed. The Turkish running question was unrecognized in the local routing check. Turkish copy is a proposal. The sample, microphone, safety and account examples describe a fictional rehearsal. Keep full notices in place.

Başvurular kapalı. Yerel denemede koşuyla ilgili Türkçe soru tanınmadı. Türkçe metinler öneri aşamasında. Mikrofon, güvenlik ve hesap örnekleri deneme ortamına ait. Ayrıntılı izin ve saklama açıklamalarını koru.

## Editing

- Edit `messages.csv` in UTF-8. Keep keys stable. Separate button labels with `~` in corresponding order. Keep the same placeholders in both languages. Localize `{reviewDate}` with an actual confirmed date and the correct time zone.
- `writing.json` contains the product story, voice and terminology. `sections.json` contains section introductions. `guards.json` holds the usage conditions. `references.txt` lists the reviewed product cues. The local audit can additionally supply a line-level record.
- Each language dictionary includes `state` for reviewers, `text` for the message and `actions` for proposed labels. The catalog adds the source and the status of each row. Proposals and UI drafts require review, examples use fictional details, rehearsal rows are test-only and status copy requires a current status check. These files contain no logic for permission or delivery.

## Rebuild the guide

Start in the extracted Source directory or the project’s branding/voice directory. The dictionary and catalog build with Python alone. Use Python 3, Node.js and the project versions of @playwright/test with Chromium and WebKit installed. Rendering the visual check sheets additionally uses Poppler, pypdf and Pillow. The branded renders additionally require the separately held artwork kit. Place its art folder beside this file, including Artwork/Shero-Encounter.svg, Logos/Shero-Orbit-O-Ink.svg, DM Sans and Fraunces WOFF2 files for Latin and Latin Extended, and both font licenses. Set SHERO_BRAND_ART to use a different kit directory.

```sh
python3 prepare.py dist
node build.mjs dist
node browser.mjs dist qa
python3 render.py dist/Shero-Product-Voice-EN-TR.pdf dist qa
```

The browser and print view share the HTML template. Review the page images and compare both languages in context before replacing a prior version. A browser test covers the guide only.


## Review boundaries

Only the dictionary source, editorial cues, writing guidance and reusable templates are part of this source edition. Product replay on the microphone candidate uses a separate local harness. Generated exports, checksums, device records and temporary files stay outside the source tree. See the accompanying screen review for the verified scenarios and limitations.
