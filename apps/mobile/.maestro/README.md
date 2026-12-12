# Maestro flows

End-to-end taps on a real device or emulator with a development or preview build installed (Maestro CLI: https://maestro.dev).

The API the build points at needs the sample seed (`SEED_SAMPLE_DATA=true`) and `MOCK_PAYMENTS=true`.

Run all flows (the sample password is `SAMPLE_PASSWORD` in apps/api/src/scripts/seed.ts):

    maestro test -e PASSWORD=<sample password> .maestro

| Flow | What it checks |
|---|---|
| login.yaml | sample customer signs in and reaches Home |
| book-seat.yaml | tomorrow's showtime, one standard seat, test payment, QR ticket |
| book-slot.yaml | tomorrow's first free futsal slot, test payment, QR ticket |
| view-qr.yaml | My bookings, confirmed booking, QR ticket |
