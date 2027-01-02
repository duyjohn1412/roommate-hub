export type SupportedLanguage = 'en' | 'vi' | 'de' | 'ja';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  short: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'vi', label: 'Tiếng Việt', short: 'VI' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
  { code: 'ja', label: '日本語', short: 'JA' },
] as const;

export interface AppStrings {
  appName: string;
  tagline: string;
  tabs: {
    home: string;
    chores: string;
    split: string;
    chat: string;
    room: string;
    activity: string;
  };
  statusLabels: {
    available: string;
    studying: string;
    sleeping: string;
    away: string;
    do_not_disturb: string;
  };
  choreStatus: {
    assigned: string;
    in_progress: string;
    completed: string;
    overdue: string;
  };
  choreEvidenceNote: string;
  paymentSelfReportNote: string;
  demoBannerPrefix: string;
  auth: {
    signIn: string;
    createAccount: string;
    continueGoogle: string;
    forgotPassword: string;
    resetTitle: string;
    resetSubtitle: string;
    sendResetLink: string;
    resetSentMessage: string;
    tryDemo: string;
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  };
  chores: {
    title: string;
    subtitle: string;
    newBtn: string;
    editBtn: string;
    deleteBtn: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    createModalTitle: string;
    editModalTitle: string;
    saveChanges: string;
  };
  split: {
    expensesTab: string;
    insightsTab: string;
    summaryTitle: string;
    forecastTitle: string;
    forecastSubtitle: string;
    projected30Days: string;
    projectedPerMember: string;
    gamificationTitle: string;
    gamificationSubtitle: string;
    points: string;
    equal: string;
    custom: string;
    percentage: string;
    itemBased: string;
  };
  chat: {
    roomChatTab: string;
    aiAssistantTab: string;
    assistantWelcome: string;
    assistantPlaceholder: string;
    roomPlaceholder: string;
    poweredByAi: string;
    offlineFallback: string;
    quickPrompts: readonly string[];
  };
  room: {
    languageTitle: string;
    languageSubtitle: string;
    editRoom: string;
    leaveRoom: string;
    signOut: string;
    resetDemo: string;
    notificationsTitle: string;
  };
  location: {
    sectionTitle: string;
    sectionSubtitle: string;
    offNotice: string;
    shareBtn: string;
    updateBtn: string;
    stopBtn: string;
    modalTitle: string;
    detectGps: string;
    detectingGps: string;
    placeLabel: string;
    noteLabel: string;
    privacyTitle: string;
    approxMode: string;
    exactMode: string;
    approxHint: string;
    exactHint: string;
    durationTitle: string;
    openMaps: string;
    presets: {
      at_dorm: string;
      on_campus: string;
      grocery: string;
      commuting: string;
      custom: string;
    };
  };
}

export const TRANSLATIONS: Record<SupportedLanguage, AppStrings> = {
  en: {
    appName: 'Roommate Hub',
    tagline: 'Live Together. Share Better.',
    tabs: {
      home: 'Home',
      chores: 'Chores',
      split: 'Split',
      chat: 'Chat',
      room: 'Room',
      activity: 'Activity',
    },
    statusLabels: {
      available: 'Available',
      studying: 'Studying',
      sleeping: 'Sleeping',
      away: 'Away',
      do_not_disturb: 'Quiet',
    },
    choreStatus: {
      assigned: 'Assigned',
      in_progress: 'In Progress',
      completed: 'Completed',
      overdue: 'Overdue',
    },
    choreEvidenceNote:
      'User-submitted completion evidence. No automated cleaning-quality verification is claimed.',
    paymentSelfReportNote:
      'Manual self-report status — Roommate Hub does not verify bank transfers.',
    demoBannerPrefix: 'DEMO',
    auth: {
      signIn: 'Sign In',
      createAccount: 'Create Account',
      continueGoogle: 'Continue with Google',
      forgotPassword: 'Forgot password?',
      resetTitle: 'Reset Password',
      resetSubtitle:
        'Enter your account email and Firebase will send a secure password reset link.',
      sendResetLink: 'Send Reset Link',
      resetSentMessage:
        'Password reset email sent! Check your inbox (and spam folder) for the reset link.',
      tryDemo: 'Explore Interactive Demo (4 Roommates)',
      fullName: 'Full Name',
      email: 'Email',
      password: 'Password',
      confirmPassword: 'Confirm Password',
    },
    chores: {
      title: 'Smart Chores',
      subtitle: 'Camera evidence marks chores Completed automatically',
      newBtn: 'New',
      editBtn: 'Edit',
      deleteBtn: 'Delete',
      deleteConfirmTitle: 'Delete Chore?',
      deleteConfirmBody:
        'This will permanently remove this chore and its current assignment for the room.',
      createModalTitle: 'Create Smart Chore',
      editModalTitle: 'Edit Smart Chore',
      saveChanges: 'Save Changes',
    },
    split: {
      expensesTab: 'Expenses',
      insightsTab: 'Insights & Forecast',
      summaryTitle: 'Spending Summary',
      forecastTitle: '30-Day Spend Forecast',
      forecastSubtitle: 'Projected from your room’s recorded spending rate',
      projected30Days: 'Projected 30-day total',
      projectedPerMember: 'Est. per roommate',
      gamificationTitle: 'Roommate Leaderboard',
      gamificationSubtitle: 'Earn points for photo-completed chores & on-time payments',
      points: 'pts',
      equal: 'Equal',
      custom: 'Custom',
      percentage: 'Percent',
      itemBased: 'By Item',
    },
    chat: {
      roomChatTab: 'Room Chat',
      aiAssistantTab: 'AI Assistant',
      assistantWelcome:
        'Hi! I am your Roommate Hub Assistant. Ask me about today’s chores, who owes what, pending payments, or next month’s spend forecast.',
      assistantPlaceholder: 'Ask about chores, bills, or forecast...',
      roomPlaceholder: 'Message your roommates...',
      poweredByAi: 'Gemini AI + Verified Room Tools',
      offlineFallback: 'Verified Room Tools (Offline Mode)',
      quickPrompts: [
        "Who's cleaning today?",
        'What do I owe?',
        "Who hasn't paid yet?",
        '30-day spend forecast?',
      ],
    },
    room: {
      languageTitle: 'Language / Ngôn ngữ',
      languageSubtitle: 'Updates app labels immediately on this device',
      editRoom: 'Edit Room',
      leaveRoom: 'Leave Room',
      signOut: 'Sign Out',
      resetDemo: 'Reset Demo Data',
      notificationsTitle: 'Notifications & Activity',
    },
    location: {
      sectionTitle: 'Location Check-In (Opt-In)',
      sectionSubtitle: 'Off by default · auto-hides when timer expires',
      offNotice:
        'You are not sharing your location. Check in anytime to let roommates know where you are — no background tracking.',
      shareBtn: 'Share Location',
      updateBtn: 'Update Check-In',
      stopBtn: 'Stop Sharing',
      modalTitle: 'Share Location Check-In',
      detectGps: 'Use Current GPS',
      detectingGps: 'Getting GPS...',
      placeLabel: 'Place / Area Label',
      noteLabel: 'Short Note (optional)',
      privacyTitle: 'Privacy Mode',
      approxMode: 'Area label only',
      exactMode: 'Exact Map Pin',
      approxHint: 'Hides your GPS coordinates — roommates only see the place label.',
      exactHint: 'Shares coordinates so roommates can view distance and open in Maps.',
      durationTitle: 'Auto-hide after',
      openMaps: 'Open in Maps',
      presets: {
        at_dorm: 'At dorm',
        on_campus: 'On campus',
        grocery: 'Grocery',
        commuting: 'On the way',
        custom: 'Custom',
      },
    },
  },
  vi: {
    appName: 'Roommate Hub',
    tagline: 'Sống chung văn minh. Chia sẻ dễ dàng.',
    tabs: {
      home: 'Trang chủ',
      chores: 'Việc nhà',
      split: 'Chia tiền',
      chat: 'Trò chuyện',
      room: 'Phòng',
      activity: 'Hoạt động',
    },
    statusLabels: {
      available: 'Rảnh',
      studying: 'Đang học',
      sleeping: 'Đang ngủ',
      away: 'Đi vắng',
      do_not_disturb: 'Yên tĩnh',
    },
    choreStatus: {
      assigned: 'Đã giao',
      in_progress: 'Đang làm',
      completed: 'Hoàn thành',
      overdue: 'Quá hạn',
    },
    choreEvidenceNote:
      'Ảnh minh chứng do thành viên tải lên (không tự động chấm độ sạch).',
    paymentSelfReportNote:
      'Trạng thái tự xác nhận thủ công — ứng dụng không tự đối soát ngân hàng.',
    demoBannerPrefix: 'DEMO',
    auth: {
      signIn: 'Đăng nhập',
      createAccount: 'Tạo tài khoản',
      continueGoogle: 'Tiếp tục với Google',
      forgotPassword: 'Quên mật khẩu?',
      resetTitle: 'Đặt lại mật khẩu',
      resetSubtitle:
        'Nhập email tài khoản, Firebase sẽ gửi liên kết đặt lại mật khẩu an toàn.',
      sendResetLink: 'Gửi liên kết đặt lại',
      resetSentMessage:
        'Đã gửi email đặt lại mật khẩu! Vui lòng kiểm tra hộp thư (và mục Spam).',
      tryDemo: 'Dùng thử Demo (4 bạn cùng phòng)',
      fullName: 'Họ và tên',
      email: 'Email',
      password: 'Mật khẩu',
      confirmPassword: 'Xác nhận mật khẩu',
    },
    chores: {
      title: 'Việc nhà thông minh',
      subtitle: 'Chụp ảnh hoàn thành tự động đóng việc — không cần duyệt',
      newBtn: 'Thêm',
      editBtn: 'Sửa',
      deleteBtn: 'Xóa',
      deleteConfirmTitle: 'Xóa việc nhà?',
      deleteConfirmBody:
        'Thao tác này sẽ xóa vĩnh viễn việc nhà và lịch phân công hiện tại khỏi phòng.',
      createModalTitle: 'Tạo việc nhà mới',
      editModalTitle: 'Chỉnh sửa việc nhà',
      saveChanges: 'Lưu thay đổi',
    },
    split: {
      expensesTab: 'Chi tiêu',
      insightsTab: 'Thống kê & Dự báo',
      summaryTitle: 'Tổng hợp chi tiêu',
      forecastTitle: 'Dự báo chi tiêu 30 ngày tới',
      forecastSubtitle: 'Ước tính từ tốc độ chi tiêu đã ghi nhận của phòng',
      projected30Days: 'Dự kiến tổng 30 ngày',
      projectedPerMember: 'Ước tính / người',
      gamificationTitle: 'Bảng xếp hạng phòng',
      gamificationSubtitle: 'Tích điểm khi hoàn thành việc nhà & đóng tiền đúng hạn',
      points: 'điểm',
      equal: 'Chia đều',
      custom: 'Tùy chỉnh',
      percentage: 'Theo %',
      itemBased: 'Theo món',
    },
    chat: {
      roomChatTab: 'Chat phòng',
      aiAssistantTab: 'Trợ lý AI',
      assistantWelcome:
        'Xin chào! Mình là Trợ lý AI của Roommate Hub. Hỏi nhanh mình về lịch trực hôm nay, công nợ của bạn, ai chưa trả tiền hoặc dự báo chi tiêu tháng tới nhé!',
      assistantPlaceholder: 'Hỏi về việc trực, công nợ, dự báo...',
      roomPlaceholder: 'Nhắn cho bạn cùng phòng...',
      poweredByAi: 'Gemini AI + Dữ liệu phòng an toàn',
      offlineFallback: 'Dữ liệu phòng trực tiếp (Offline)',
      quickPrompts: [
        'Hôm nay ai trực?',
        'Tôi đang nợ bao nhiêu?',
        'Ai chưa trả tiền?',
        'Dự báo chi tiêu 30 ngày?',
      ],
    },
    room: {
      languageTitle: 'Ngôn ngữ giao diện',
      languageSubtitle: 'Đổi ngôn ngữ tức thì trên thiết bị này',
      editRoom: 'Sửa phòng',
      leaveRoom: 'Rời phòng',
      signOut: 'Đăng xuất',
      resetDemo: 'Đặt lại dữ liệu Demo',
      notificationsTitle: 'Thông báo & Hoạt động',
    },
    location: {
      sectionTitle: 'Chia sẻ vị trí (Tùy chọn)',
      sectionSubtitle: 'Mặc định tắt · tự động ẩn khi hết thời hạn',
      offNotice:
        'Bạn chưa chia sẻ vị trí. Có thể check-in nhanh khi đi mua đồ hoặc đang về phòng — không theo dõi ngầm.',
      shareBtn: 'Chia sẻ vị trí',
      updateBtn: 'Cập nhật',
      stopBtn: 'Tắt chia sẻ',
      modalTitle: 'Check-in vị trí',
      detectGps: 'Lấy GPS hiện tại',
      detectingGps: 'Đang lấy GPS...',
      placeLabel: 'Tên khu vực / địa điểm',
      noteLabel: 'Ghi chú ngắn (tùy chọn)',
      privacyTitle: 'Chế độ riêng tư',
      approxMode: 'Chỉ tên khu vực',
      exactMode: 'Ghim vị trí Maps',
      approxHint: 'Ẩn tọa độ GPS — bạn cùng phòng chỉ thấy tên khu vực.',
      exactHint: 'Gửi tọa độ để xem khoảng cách và mở trực tiếp trên Maps.',
      durationTitle: 'Tự động ẩn sau',
      openMaps: 'Mở Maps',
      presets: {
        at_dorm: 'Ở KTX/Phòng',
        on_campus: 'Ở trường',
        grocery: 'Đi siêu thị',
        commuting: 'Đang về',
        custom: 'Tự nhập',
      },
    },
  },
  de: {
    appName: 'Roommate Hub',
    tagline: 'Zusammen leben. Besser teilen.',
    tabs: {
      home: 'Start',
      chores: 'Aufgaben',
      split: 'Teilen',
      chat: 'Chat',
      room: 'Zimmer',
      activity: 'Aktivität',
    },
    statusLabels: {
      available: 'Frei',
      studying: 'Lernen',
      sleeping: 'Schlafen',
      away: 'Abwesend',
      do_not_disturb: 'Ruhe',
    },
    choreStatus: {
      assigned: 'Zugewiesen',
      in_progress: 'In Arbeit',
      completed: 'Erledigt',
      overdue: 'Überfällig',
    },
    choreEvidenceNote:
      'Vom Mitglied hochgeladener Nachweis. Keine automatische Qualitätsprüfung.',
    paymentSelfReportNote:
      'Manuelle Selbstmeldung — keine automatische Bankprüfung.',
    demoBannerPrefix: 'DEMO',
    auth: {
      signIn: 'Anmelden',
      createAccount: 'Konto erstellen',
      continueGoogle: 'Mit Google fortfahren',
      forgotPassword: 'Passwort vergessen?',
      resetTitle: 'Passwort zurücksetzen',
      resetSubtitle:
        'Gib deine E-Mail ein und Firebase sendet dir einen sicheren Reset-Link.',
      sendResetLink: 'Reset-Link senden',
      resetSentMessage:
        'E-Mail gesendet! Prüfe deinen Posteingang (und Spam-Ordner).',
      tryDemo: 'Interaktive Demo testen (4 Mitbewohner)',
      fullName: 'Vollständiger Name',
      email: 'E-Mail',
      password: 'Passwort',
      confirmPassword: 'Passwort bestätigen',
    },
    chores: {
      title: 'Smarte Aufgaben',
      subtitle: 'Foto-Nachweis schließt Aufgaben automatisch ab',
      newBtn: 'Neu',
      editBtn: 'Bearbeiten',
      deleteBtn: 'Löschen',
      deleteConfirmTitle: 'Aufgabe löschen?',
      deleteConfirmBody:
        'Diese Aufgabe und Zuweisung werden dauerhaft aus dem Zimmer entfernt.',
      createModalTitle: 'Aufgabe erstellen',
      editModalTitle: 'Aufgabe bearbeiten',
      saveChanges: 'Speichern',
    },
    split: {
      expensesTab: 'Ausgaben',
      insightsTab: 'Analysen & Prognose',
      summaryTitle: 'Ausgabenübersicht',
      forecastTitle: '30-Tage-Prognose',
      forecastSubtitle: 'Basierend auf den bisherigen Zimmerausgaben',
      projected30Days: 'Prognose 30 Tage',
      projectedPerMember: 'Ca. pro Person',
      gamificationTitle: 'WG-Rangliste',
      gamificationSubtitle: 'Punkte für erledigte Aufgaben & pünktliche Zahlungen',
      points: 'Pkt.',
      equal: 'Gleich',
      custom: 'Manuell',
      percentage: 'Prozent',
      itemBased: 'Artikel',
    },
    chat: {
      roomChatTab: 'WG-Chat',
      aiAssistantTab: 'KI-Assistent',
      assistantWelcome:
        'Hallo! Frag mich nach heutigen Aufgaben, offenen Beträgen, unbezahlten Rechnungen oder der 30-Tage-Prognose.',
      assistantPlaceholder: 'Frage zu Aufgaben oder Ausgaben...',
      roomPlaceholder: 'Nachricht an Mitbewohner...',
      poweredByAi: 'Gemini AI + Zimmer-Tools',
      offlineFallback: 'Zimmer-Tools (Offline)',
      quickPrompts: [
        'Wer putzt heute?',
        'Was schulde ich?',
        'Wer hat noch nicht bezahlt?',
        '30-Tage-Prognose?',
      ],
    },
    room: {
      languageTitle: 'Sprache',
      languageSubtitle: 'Ändert die Sprache sofort auf diesem Gerät',
      editRoom: 'Bearbeiten',
      leaveRoom: 'Verlassen',
      signOut: 'Abmelden',
      resetDemo: 'Demo zurücksetzen',
      notificationsTitle: 'Benachrichtigungen',
    },
    location: {
      sectionTitle: 'Standort-Check-in (Opt-in)',
      sectionSubtitle: 'Standardmäßig aus · läuft automatisch ab',
      offNotice:
        'Du teilst deinen Standort nicht. Teile optional einen Check-in — kein Hintergrund-Tracking.',
      shareBtn: 'Standort teilen',
      updateBtn: 'Aktualisieren',
      stopBtn: 'Beenden',
      modalTitle: 'Standort teilen',
      detectGps: 'Aktuelles GPS nutzen',
      detectingGps: 'GPS wird gesucht...',
      placeLabel: 'Ort / Bereich',
      noteLabel: 'Kurze Notiz (optional)',
      privacyTitle: 'Datenschutzmodus',
      approxMode: 'Nur Bereich',
      exactMode: 'Genauer Pin',
      approxHint: 'Verbirgt GPS-Koordinaten — nur der Bereichsname ist sichtbar.',
      exactHint: 'Teilt Koordinaten für Distanz und Karten-Link.',
      durationTitle: 'Automatisch ausblenden nach',
      openMaps: 'In Maps öffnen',
      presets: {
        at_dorm: 'Im Wohnheim',
        on_campus: 'Am Campus',
        grocery: 'Einkaufen',
        commuting: 'Unterwegs',
        custom: 'Eigenes',
      },
    },
  },
  ja: {
    appName: 'Roommate Hub',
    tagline: '一緒に暮らす、もっと公平に。',
    tabs: {
      home: 'ホーム',
      chores: '家事',
      split: '割り勘',
      chat: 'チャット',
      room: 'ルーム',
      activity: '通知',
    },
    statusLabels: {
      available: '在室',
      studying: '勉強中',
      sleeping: '睡眠中',
      away: '外出',
      do_not_disturb: '静かに',
    },
    choreStatus: {
      assigned: '担当中',
      in_progress: '作業中',
      completed: '完了',
      overdue: '期限切れ',
    },
    choreEvidenceNote: 'ユーザーが提出した完了写真です（清掃品質の自動判定ではありません）。',
    paymentSelfReportNote: '手動の自己申告ステータスです（銀行振込の自動確認はありません）。',
    demoBannerPrefix: 'DEMO',
    auth: {
      signIn: 'ログイン',
      createAccount: 'アカウント作成',
      continueGoogle: 'Googleで続ける',
      forgotPassword: 'パスワードをお忘れですか？',
      resetTitle: 'パスワード再設定',
      resetSubtitle: '登録メールアドレスに再設定リンクを送信します。',
      sendResetLink: '送信する',
      resetSentMessage: '再設定メールを送信しました。受信トレイをご確認ください。',
      tryDemo: 'デモを試す（4人のルームメイト）',
      fullName: '氏名',
      email: 'メールアドレス',
      password: 'パスワード',
      confirmPassword: 'パスワード確認',
    },
    chores: {
      title: 'スマート家事',
      subtitle: '写真アップロードで自動的に完了します',
      newBtn: '新規',
      editBtn: '編集',
      deleteBtn: '削除',
      deleteConfirmTitle: '家事を削除しますか？',
      deleteConfirmBody: 'この家事と現在の担当割り当てを完全に削除します。',
      createModalTitle: '家事を作成',
      editModalTitle: '家事を編集',
      saveChanges: '変更を保存',
    },
    split: {
      expensesTab: '支出',
      insightsTab: '統計・予測',
      summaryTitle: '支出サマリー',
      forecastTitle: '30日間の支出予測',
      forecastSubtitle: 'これまでの記録に基づく自動予測',
      projected30Days: '30日予測合計',
      projectedPerMember: '1人あたり目安',
      gamificationTitle: 'ルームランキング',
      gamificationSubtitle: '家事完了と期限内支払いでポイント獲得',
      points: 'pt',
      equal: '均等',
      custom: 'カスタム',
      percentage: '割合',
      itemBased: '品目別',
    },
    chat: {
      roomChatTab: 'チャット',
      aiAssistantTab: 'AIアシスタント',
      assistantWelcome:
        'こんにちは！今日の当番、自分の支払い残高、未払いの人、30日間の支出予測について聞いてください。',
      assistantPlaceholder: '当番や支払いについて質問...',
      roomPlaceholder: 'ルームメイトにメッセージ...',
      poweredByAi: 'Gemini AI + ルームデータ',
      offlineFallback: 'ルームデータ（オフライン）',
      quickPrompts: [
        '今日の当番は誰？',
        '私はいくら払う？',
        '未払いの人は誰？',
        '30日間の支出予測は？',
      ],
    },
    room: {
      languageTitle: '表示言語',
      languageSubtitle: 'この端末の言語をすぐに切り替えます',
      editRoom: 'ルーム編集',
      leaveRoom: '退出',
      signOut: 'ログアウト',
      resetDemo: 'デモ初期化',
      notificationsTitle: '通知と履歴',
    },
    location: {
      sectionTitle: '位置チェックイン（任意）',
      sectionSubtitle: '初期設定はオフ · 期限後に自動非表示',
      offNotice:
        '現在位置は共有されていません。必要なときだけチェックインできます（バックグラウンド追跡なし）。',
      shareBtn: '位置を共有',
      updateBtn: '更新',
      stopBtn: '共有を停止',
      modalTitle: '位置チェックインを共有',
      detectGps: '現在地のGPSを取得',
      detectingGps: 'GPS取得中...',
      placeLabel: '場所・エリア名',
      noteLabel: 'メモ（任意）',
      privacyTitle: 'プライバシー設定',
      approxMode: 'エリア名のみ',
      exactMode: '正確なピン',
      approxHint: 'GPS座標は隠され、エリア名のみ共有されます。',
      exactHint: '距離表示とマップ表示のため座標を共有します。',
      durationTitle: '自動非表示まで',
      openMaps: 'マップで開く',
      presets: {
        at_dorm: '寮・部屋',
        on_campus: '大学',
        grocery: '買い物',
        commuting: '帰宅中',
        custom: 'カスタム',
      },
    },
  },
};

// Backwards-compatible default export for components that import `strings` directly
export const strings = TRANSLATIONS.en;
