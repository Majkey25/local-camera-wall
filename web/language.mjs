import { backupPasswordMin } from '../settings-format.mjs';

const english = {
  'Kamery': 'Cameras',
  'Nastavení': 'Settings',
  'Resetovat rozložení': 'Reset layout',
  'Rozložení obnoveno.': 'Layout reset.',
  'Hotovo': 'Done',
  'Přidat kameru': 'Add camera',
  'Přidejte první kameru.': 'Add your first camera.',
  'Upravit kameru': 'Edit camera',
  'Název': 'Name',
  'Adresa RTSP': 'RTSP address',
  'Přihlašovací údaje zadejte do polí níže.': 'Enter the camera credentials below.',
  'Uživatelské jméno': 'Username',
  'Heslo kamery': 'Camera password',
  'Prázdné pole ponechá uložené heslo.': 'Leave blank to keep the saved password.',
  'Potvrdit odebrání': 'Confirm removal',
  'Odebrat': 'Remove',
  'Zrušit': 'Cancel',
  'Uložit': 'Save',
  '{name}, pozice {position} z {total}.': '{name}, position {position} of {total}.',
  'Změněna velikost záběru {name}.': 'Resized {name}.',
  'Načítám kamery…': 'Loading cameras…',
  'Živé záběry': 'Live feeds',
  'Živě': 'Live',
  'Přehrávání je pozastavené.': 'Playback paused.',
  'Videoslužba se zastavila. V okně aplikace Kamery stiskněte Ctrl+C a znovu spusťte start.cmd.':
    'The video service stopped. Press Ctrl+C in the Camera Wall terminal, then run start.cmd again.',
  'Připojuji…': 'Connecting…',
  'Čekám na data…': 'Buffering…',
  'Kamera je nedostupná.': 'Camera unavailable.',
  'Kamera odmítla přihlášení.': 'The camera rejected the credentials.',
  'Tento prohlížeč nepodporuje přehrávání.': 'This browser cannot play the stream.',
  'Zkusit znovu': 'Retry',
  'Přesunout na pozici': 'Move to position',
  'Velikost záběru': 'Feed size',
  'Celá obrazovka': 'Full screen',
  'Ukončit celou obrazovku': 'Exit full screen',
  'Celou obrazovku se nepodařilo přepnout.': 'Could not toggle full screen.',
  'Nastavení kamery {name}': 'Camera settings for {name}',
  'Přesunout {name}': 'Move {name}',
  'Změnit velikost {name}': 'Resize {name}',
  'Zmenšit {name}': 'Shrink {name}',
  'Zvětšit {name}': 'Enlarge {name}',
  'Jazyk aplikace': 'App language',
  'Vzhled': 'Appearance',
  'Podle systému': 'System default',
  'Světlý': 'Light',
  'Tmavý': 'Dark',
  'Import nastavení': 'Import settings',
  'Export nastavení': 'Export settings',
  'Importovat nastavení': 'Import settings',
  'Exportovat nastavení': 'Export settings',
  'Stažení zálohy bylo spuštěno.': 'Backup download started.',
  'Nastavení bylo obnoveno.': 'Settings restored.',
  'Uložené nastavení nelze načíst. Povolte ukládání dat webu a obnovte stránku.':
    'Could not load saved settings. Allow site storage and reload this page.',
  'Změny platí jen na této kartě. Povolte ukládání dat webu nebo uvolněte místo a zkuste to znovu.':
    'Changes apply only to this tab. Allow site storage or free up space and try again.',
  'Nastavení nebylo nahrazeno. Povolte ukládání dat webu nebo uvolněte místo a zkuste to znovu.':
    'Settings were not replaced. Allow site storage or free up space and try again.',
  'Kamery byly nahrazeny. Rozložení, vzhled a jazyk se nepodařilo uložit. Povolte ukládání dat webu nebo uvolněte místo a opakujte import.':
    'Cameras were replaced. The layout, appearance and language could not be saved. Allow site storage or free up space and import again.',
  'Soubor se zálohou': 'Backup file',
  'Soubor se zálohou je příliš velký.': 'The backup file is too large.',
  'Soubor není platná záloha aplikace Kamery.': 'This is not a valid Camera Wall backup.',
  'Heslo k záloze': 'Backup password',
  'Zopakujte heslo': 'Confirm password',
  'Hesla k záloze se neshodují.': 'The backup passwords do not match.',
  'Heslo nesouhlasí nebo je záloha poškozená.': 'The password is incorrect or the backup is damaged.',
  'Záloha obsahuje kamery, jejich hesla, rozložení, vzhled a jazyk. Zvolte pro ni samostatné heslo o délce alespoň {min} znaků.':
    'The backup includes cameras, their passwords, layout, appearance and language. Set a separate password of at least {min} characters.',
  'Import nahradí aktuální kamery, rozložení, vzhled a jazyk.':
    'Importing replaces the current cameras, layout, appearance and language.',
  'Zpět': 'Back',
  'Zpracovávám…': 'Working…',
  'Nahradit nastavení': 'Replace settings',
  'Stáhnout zálohu': 'Download backup',
  'Přístup je povolen pouze z tohoto počítače.': 'Access is limited to this computer.',
  'Neplatný původ požadavku.': 'Invalid request origin.',
  'Otevřete Kamery pomocí souboru start.cmd.': 'Open the app using start.cmd.',
  'Platnost relace vypršela. Znovu otevřete Kamery pomocí souboru start.cmd.':
    'This session has expired. Run start.cmd to reopen Camera Wall.',
  'Aplikace Kamery neodpovídá. Zkontrolujte, zda běží, nebo ji spusťte pomocí souboru start.cmd.':
    'Camera Wall is not responding. Check that it’s running or launch it with start.cmd.',
  'Relaci se nepodařilo otevřít. Povolte ukládání dat webu nebo uvolněte místo a znovu spusťte start.cmd.':
    'Could not open the camera session. Allow site storage or free up space, then run start.cmd again.',
  'Kamery se nepodařilo spustit. Zkontrolujte chybu v okně aplikace a znovu spusťte start.cmd.':
    'Camera Wall could not start. Check the error in the terminal and run start.cmd again.',
  'Rozhraní se nepodařilo načíst. V okně aplikace stiskněte Ctrl+C a znovu spusťte start.cmd.':
    'The dashboard could not load. Press Ctrl+C in the terminal, then run start.cmd again.',
  'Otevřete aplikaci pomocí souboru start.cmd.': 'Open the app using start.cmd.',
  'Stránka neexistuje.': 'Page not found.',
  'Požadovaná operace neexistuje.': 'This operation is unavailable.',
  'Zadané údaje musí být ve formátu JSON.': 'The request must be in JSON format.',
  'Zadané údaje jsou příliš dlouhé.': 'The input is too large.',
  'Zadané údaje nelze přečíst.': 'Could not read the input.',
  'Počkejte na dokončení operace se zálohou.': 'Wait for the current backup operation to finish.',
  'Potvrďte nahrazení nastavení.': 'Confirm replacing the settings.',
  'Kamera se mezitím změnila. Před novým načtením si zkopírujte úpravy, které chcete zachovat.':
    'This camera has changed. Copy any edits you want to keep before reloading.',
  'Kamera byla odebrána. Zkopírujte si úpravy a případně přidejte kameru znovu.':
    'This camera was removed. Copy your edits if you want to add it again.',
  'Načíst kameru znovu': 'Reload camera',
  'Přehled má kapacitu 24 kamer.': 'The wall supports up to 24 cameras.',
  'Akci se nepodařilo dokončit.': 'Could not complete the operation.',
  'Akci se nepodařilo dokončit. Zkontrolujte úložiště aplikace.': 'Could not complete the operation. Check the app storage.',
  'Zadejte adresu RTSP bez mezer a přihlašovacích údajů.': 'Enter an RTSP address without spaces or credentials.',
  'Zadejte RTSP adresu s číselnou IPv4 adresou kamery.': 'Enter an RTSP address with the camera’s numeric IPv4 address.',
  'Adresa kamery musí být z privátní sítě.': 'The camera address must be on a private network.',
  'Zadejte název kamery do 60 znaků.': 'Enter a camera name of up to 60 characters.',
  'Uživatelské jméno kamery je neplatné.': 'The camera username is invalid.',
  'Při změně adresy nebo uživatele zadejte heslo znovu.': 'Re-enter the password when changing the address or username.',
  'Zadejte platné heslo a uživatelské jméno.': 'Enter a valid password and username.',
  'Windows nemůže uložit nebo otevřít heslo kamery.': 'Windows could not save or read the camera password.',
  [`Zadejte heslo k záloze o délce alespoň ${backupPasswordMin} znaků bez řídicích znaků.`]:
    `Enter a backup password of at least ${backupPasswordMin} characters without control characters.`,
  'Nastavení je pro export příliš velké.': 'The settings are too large to export.',
};

export function deviceLanguage(languages) {
  return languages.map(tag => tag.toLowerCase().split('-')[0]).find(lang => lang === 'cs' || lang === 'en') ?? 'en';
}

export function translate(language, message, values) {
  const text = language === 'en' && Object.hasOwn(english, message) ? english[message] : message;
  return values ? text.replace(/\{(\w+)\}/gu, (_, key) => values[key]) : text;
}
