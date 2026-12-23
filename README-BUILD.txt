Chỉ còn code (không exe, không node_modules, không file build).
npm install          # tải Stockfish 19
npm run build        # -> dist/chess.html (game 1 file)
npm run build:apk    # build + gradle assembleRelease -> apk/proj/app/build/outputs/apk/release/ (cần Android SDK, sửa apk/proj/local.properties)
npm run build:exe    # cần Go (GOOS=windows GOARCH=amd64 nếu build từ Linux/Mac)
npm run build:setup
