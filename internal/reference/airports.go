package reference

import (
	"math"
	"strings"
)

// airportRow is one origin airport of the Saudi market. The first city alias
// owns the city name: "london" resolves to LHR, "gatwick" to LGW.
type airportRow struct {
	iata, city, country, tz string
	lat, lon                float64
	utcMin                  int    // standard-time UTC offset in minutes
	aliases                 string // comma-separated, lowercase
}

// airports are the origins of the Saudi market: major international
// airports with Umrah traffic, on every continent. Times are standard time
// (no daylight saving) — good enough for the sandbox schedule model.
var airports = []airportRow{
	// Southeast Asia
	{"CGK", "Jakarta", "ID", "Asia/Jakarta", -6.1256, 106.6559, 420, "jakarta,soekarno hatta,soetta,tangerang,bekasi,depok,bogor,jabodetabek,jkt"},
	{"SUB", "Surabaya", "ID", "Asia/Jakarta", -7.3798, 112.7868, 420, "surabaya,juanda,sidoarjo,sby"},
	{"KNO", "Medan", "ID", "Asia/Jakarta", 3.6422, 98.8853, 420, "medan,kualanamu"},
	{"UPG", "Makassar", "ID", "Asia/Makassar", -5.0617, 119.554, 480, "makassar,hasanuddin,ujung pandang"},
	{"BTH", "Batam", "ID", "Asia/Jakarta", 1.121, 104.1187, 420, "batam,hang nadim"},
	{"YIA", "Yogyakarta", "ID", "Asia/Jakarta", -7.9005, 110.0573, 420, "yogyakarta,jogja,jogjakarta,kulon progo"},
	{"SOC", "Solo", "ID", "Asia/Jakarta", -7.5161, 110.7569, 420, "solo,surakarta,adi soemarmo"},
	{"SRG", "Semarang", "ID", "Asia/Jakarta", -6.9727, 110.3754, 420, "semarang,ahmad yani"},
	{"BPN", "Balikpapan", "ID", "Asia/Makassar", -1.2683, 116.8945, 480, "balikpapan,sepinggan"},
	{"PDG", "Padang", "ID", "Asia/Jakarta", -0.7869, 100.2806, 420, "padang,minangkabau"},
	{"BTJ", "Banda Aceh", "ID", "Asia/Jakarta", 5.5236, 95.4206, 420, "banda aceh,aceh,sultan iskandar muda"},
	{"PLM", "Palembang", "ID", "Asia/Jakarta", -2.8983, 104.6997, 420, "palembang"},
	{"PKU", "Pekanbaru", "ID", "Asia/Jakarta", 0.4608, 101.4445, 420, "pekanbaru"},
	{"LOP", "Lombok", "ID", "Asia/Makassar", -8.7573, 116.2767, 480, "lombok,mataram,praya"},
	{"DPS", "Denpasar (Bali)", "ID", "Asia/Makassar", -8.7482, 115.1672, 480, "denpasar,bali,ngurah rai"},
	{"BDJ", "Banjarmasin", "ID", "Asia/Makassar", -3.4424, 114.7625, 480, "banjarmasin,syamsudin noor"},
	{"KUL", "Kuala Lumpur", "MY", "Asia/Kuala_Lumpur", 2.7456, 101.7099, 480, "kuala lumpur,klia,kl,sepang"},
	{"PEN", "Penang", "MY", "Asia/Kuala_Lumpur", 5.2971, 100.2769, 480, "penang,pulau pinang,george town"},
	{"JHB", "Johor Bahru", "MY", "Asia/Kuala_Lumpur", 1.6413, 103.6697, 480, "johor bahru,johor,senai"},
	{"KBR", "Kota Bharu", "MY", "Asia/Kuala_Lumpur", 6.1669, 102.293, 480, "kota bharu,kelantan"},
	{"BKI", "Kota Kinabalu", "MY", "Asia/Kuala_Lumpur", 5.9372, 116.0515, 480, "kota kinabalu,sabah"},
	{"KCH", "Kuching", "MY", "Asia/Kuala_Lumpur", 1.4847, 110.3469, 480, "kuching,sarawak"},
	{"SIN", "Singapore", "SG", "Asia/Singapore", 1.3644, 103.9915, 480, "singapore,singapura,changi"},
	{"BWN", "Bandar Seri Begawan", "BN", "Asia/Brunei", 4.9442, 114.9284, 480, "brunei,bandar seri begawan"},
	{"BKK", "Bangkok", "TH", "Asia/Bangkok", 13.69, 100.7501, 420, "bangkok,suvarnabhumi"},
	{"HDY", "Hat Yai", "TH", "Asia/Bangkok", 6.9332, 100.3927, 420, "hat yai,songkhla"},
	{"MNL", "Manila", "PH", "Asia/Manila", 14.5086, 121.0198, 480, "manila,ninoy aquino"},
	{"ZAM", "Zamboanga", "PH", "Asia/Manila", 6.9224, 122.0596, 480, "zamboanga"},
	{"SGN", "Ho Chi Minh City", "VN", "Asia/Ho_Chi_Minh", 10.8188, 106.6519, 420, "ho chi minh,saigon,ho chi minh city"},
	{"RGN", "Yangon", "MM", "Asia/Yangon", 16.9073, 96.1332, 390, "yangon,rangoon"},
	// East Asia & Oceania
	{"HKG", "Hong Kong", "HK", "Asia/Hong_Kong", 22.308, 113.9185, 480, "hong kong"},
	{"PEK", "Beijing", "CN", "Asia/Shanghai", 40.0799, 116.6031, 480, "beijing,peking"},
	{"PVG", "Shanghai", "CN", "Asia/Shanghai", 31.1443, 121.8083, 480, "shanghai,pudong"},
	{"CAN", "Guangzhou", "CN", "Asia/Shanghai", 23.3924, 113.2988, 480, "guangzhou,canton"},
	{"URC", "Urumqi", "CN", "Asia/Shanghai", 43.9071, 87.4742, 480, "urumqi,xinjiang"},
	{"KMG", "Kunming", "CN", "Asia/Shanghai", 25.1019, 102.9292, 480, "kunming,yunnan"},
	{"ICN", "Seoul", "KR", "Asia/Seoul", 37.4602, 126.4407, 540, "seoul,incheon"},
	{"NRT", "Tokyo", "JP", "Asia/Tokyo", 35.772, 140.3929, 540, "tokyo,narita"},
	{"KIX", "Osaka", "JP", "Asia/Tokyo", 34.4347, 135.244, 540, "osaka,kansai"},
	{"SYD", "Sydney", "AU", "Australia/Sydney", -33.9399, 151.1753, 600, "sydney,kingsford smith"},
	{"MEL", "Melbourne", "AU", "Australia/Melbourne", -37.669, 144.841, 600, "melbourne,tullamarine"},
	{"PER", "Perth", "AU", "Australia/Perth", -31.9385, 115.9672, 480, "perth"},
	{"BNE", "Brisbane", "AU", "Australia/Brisbane", -27.3842, 153.1175, 600, "brisbane"},
	{"AKL", "Auckland", "NZ", "Pacific/Auckland", -37.0082, 174.785, 720, "auckland,new zealand"},
	// South Asia
	{"KHI", "Karachi", "PK", "Asia/Karachi", 24.9065, 67.1608, 300, "karachi,jinnah"},
	{"LHE", "Lahore", "PK", "Asia/Karachi", 31.5216, 74.4036, 300, "lahore,allama iqbal"},
	{"ISB", "Islamabad", "PK", "Asia/Karachi", 33.5491, 72.8256, 300, "islamabad,rawalpindi"},
	{"PEW", "Peshawar", "PK", "Asia/Karachi", 33.9939, 71.5146, 300, "peshawar,bacha khan"},
	{"MUX", "Multan", "PK", "Asia/Karachi", 30.2032, 71.4191, 300, "multan"},
	{"SKT", "Sialkot", "PK", "Asia/Karachi", 32.5356, 74.3639, 300, "sialkot"},
	{"LYP", "Faisalabad", "PK", "Asia/Karachi", 31.365, 72.9948, 300, "faisalabad"},
	{"UET", "Quetta", "PK", "Asia/Karachi", 30.2514, 66.9378, 300, "quetta"},
	{"DEL", "Delhi", "IN", "Asia/Kolkata", 28.5562, 77.1, 330, "delhi,new delhi,indira gandhi"},
	{"BOM", "Mumbai", "IN", "Asia/Kolkata", 19.0896, 72.8656, 330, "mumbai,bombay"},
	{"HYD", "Hyderabad", "IN", "Asia/Kolkata", 17.2403, 78.4294, 330, "hyderabad"},
	{"MAA", "Chennai", "IN", "Asia/Kolkata", 12.9941, 80.1709, 330, "chennai,madras"},
	{"BLR", "Bengaluru", "IN", "Asia/Kolkata", 13.1986, 77.7066, 330, "bengaluru,bangalore"},
	{"CCU", "Kolkata", "IN", "Asia/Kolkata", 22.6547, 88.4467, 330, "kolkata,calcutta"},
	{"CCJ", "Kozhikode", "IN", "Asia/Kolkata", 11.1368, 75.9553, 330, "kozhikode,calicut"},
	{"COK", "Kochi", "IN", "Asia/Kolkata", 10.152, 76.4019, 330, "kochi,cochin"},
	{"TRV", "Thiruvananthapuram", "IN", "Asia/Kolkata", 8.4821, 76.92, 330, "thiruvananthapuram,trivandrum"},
	{"LKO", "Lucknow", "IN", "Asia/Kolkata", 26.7606, 80.8893, 330, "lucknow"},
	{"AMD", "Ahmedabad", "IN", "Asia/Kolkata", 23.0772, 72.6347, 330, "ahmedabad"},
	{"SXR", "Srinagar", "IN", "Asia/Kolkata", 33.9871, 74.7742, 330, "srinagar,kashmir"},
	{"DAC", "Dhaka", "BD", "Asia/Dhaka", 23.8433, 90.3978, 360, "dhaka,dacca"},
	{"CGP", "Chittagong", "BD", "Asia/Dhaka", 22.2496, 91.8133, 360, "chittagong,chattogram"},
	{"ZYL", "Sylhet", "BD", "Asia/Dhaka", 24.9632, 91.8668, 360, "sylhet"},
	{"CMB", "Colombo", "LK", "Asia/Colombo", 7.1808, 79.8841, 330, "colombo,sri lanka"},
	{"MLE", "Malé", "MV", "Indian/Maldives", 4.1918, 73.5291, 300, "male,maldives"},
	{"KTM", "Kathmandu", "NP", "Asia/Kathmandu", 27.6966, 85.3591, 345, "kathmandu,nepal"},
	{"KBL", "Kabul", "AF", "Asia/Kabul", 34.5659, 69.2123, 270, "kabul,afghanistan"},
	// Central Asia, Caucasus, Russia
	{"TAS", "Tashkent", "UZ", "Asia/Tashkent", 41.2579, 69.2812, 300, "tashkent,uzbekistan"},
	{"SKD", "Samarkand", "UZ", "Asia/Samarkand", 39.7005, 66.9838, 300, "samarkand"},
	{"ALA", "Almaty", "KZ", "Asia/Almaty", 43.3521, 77.0405, 300, "almaty,kazakhstan"},
	{"NQZ", "Astana", "KZ", "Asia/Almaty", 51.0222, 71.4669, 300, "astana,nur-sultan"},
	{"FRU", "Bishkek", "KG", "Asia/Bishkek", 43.0613, 74.4776, 360, "bishkek,kyrgyzstan"},
	{"DYU", "Dushanbe", "TJ", "Asia/Dushanbe", 38.5433, 68.825, 300, "dushanbe,tajikistan"},
	{"ASB", "Ashgabat", "TM", "Asia/Ashgabat", 37.9868, 58.361, 300, "ashgabat,turkmenistan"},
	{"GYD", "Baku", "AZ", "Asia/Baku", 40.4675, 50.0467, 240, "baku,azerbaijan"},
	{"SVO", "Moscow", "RU", "Europe/Moscow", 55.9726, 37.4146, 180, "moscow,sheremetyevo"},
	{"KZN", "Kazan", "RU", "Europe/Moscow", 55.6062, 49.2787, 180, "kazan,tatarstan"},
	{"MCX", "Makhachkala", "RU", "Europe/Moscow", 42.8168, 47.6523, 180, "makhachkala,dagestan"},
	{"GRV", "Grozny", "RU", "Europe/Moscow", 43.3883, 45.6986, 180, "grozny,chechnya"},
	// Middle East
	{"DXB", "Dubai", "AE", "Asia/Dubai", 25.2532, 55.3657, 240, "dubai"},
	{"AUH", "Abu Dhabi", "AE", "Asia/Dubai", 24.433, 54.6511, 240, "abu dhabi"},
	{"SHJ", "Sharjah", "AE", "Asia/Dubai", 25.3286, 55.5172, 240, "sharjah"},
	{"DOH", "Doha", "QA", "Asia/Qatar", 25.2731, 51.6081, 180, "doha,qatar"},
	{"BAH", "Bahrain", "BH", "Asia/Bahrain", 26.2708, 50.6336, 180, "bahrain,manama"},
	{"KWI", "Kuwait City", "KW", "Asia/Kuwait", 29.2266, 47.9689, 180, "kuwait,kuwait city"},
	{"MCT", "Muscat", "OM", "Asia/Muscat", 23.5933, 58.2844, 240, "muscat,oman"},
	{"AMM", "Amman", "JO", "Asia/Amman", 31.7226, 35.9932, 180, "amman,jordan,queen alia"},
	{"BEY", "Beirut", "LB", "Asia/Beirut", 33.8209, 35.4884, 120, "beirut,lebanon"},
	{"DAM", "Damascus", "SY", "Asia/Damascus", 33.4115, 36.5156, 180, "damascus,syria"},
	{"BGW", "Baghdad", "IQ", "Asia/Baghdad", 33.2625, 44.2346, 180, "baghdad,iraq"},
	{"BSR", "Basra", "IQ", "Asia/Baghdad", 30.5491, 47.6621, 180, "basra,basrah"},
	{"EBL", "Erbil", "IQ", "Asia/Baghdad", 36.2376, 43.9632, 180, "erbil,arbil"},
	{"IKA", "Tehran", "IR", "Asia/Tehran", 35.4161, 51.1522, 210, "tehran,iran"},
	{"MHD", "Mashhad", "IR", "Asia/Tehran", 36.2352, 59.641, 210, "mashhad"},
	{"ADE", "Aden", "YE", "Asia/Aden", 12.8295, 45.0288, 180, "aden,yemen"},
	{"IST", "Istanbul", "TR", "Europe/Istanbul", 41.2753, 28.7519, 180, "istanbul,turkey,turkiye,turki"},
	{"SAW", "Istanbul Sabiha Gökçen", "TR", "Europe/Istanbul", 40.8986, 29.3092, 180, "sabiha gokcen,sabiha"},
	{"ESB", "Ankara", "TR", "Europe/Istanbul", 40.1281, 32.9951, 180, "ankara"},
	{"ADB", "Izmir", "TR", "Europe/Istanbul", 38.2924, 27.157, 180, "izmir"},
	{"AYT", "Antalya", "TR", "Europe/Istanbul", 36.8987, 30.8005, 180, "antalya"},
	// Africa
	{"CAI", "Cairo", "EG", "Africa/Cairo", 30.1219, 31.4056, 120, "cairo,egypt,mesir"},
	{"HBE", "Alexandria", "EG", "Africa/Cairo", 30.9177, 29.6964, 120, "alexandria,borg el arab"},
	{"PZU", "Port Sudan", "SD", "Africa/Khartoum", 19.4336, 37.2341, 120, "port sudan,sudan,khartoum"},
	{"ADD", "Addis Ababa", "ET", "Africa/Addis_Ababa", 8.9779, 38.7993, 180, "addis ababa,ethiopia"},
	{"NBO", "Nairobi", "KE", "Africa/Nairobi", -1.3192, 36.9278, 180, "nairobi,kenya"},
	{"MBA", "Mombasa", "KE", "Africa/Nairobi", -4.0348, 39.5942, 180, "mombasa"},
	{"DAR", "Dar es Salaam", "TZ", "Africa/Dar_es_Salaam", -6.8781, 39.2026, 180, "dar es salaam,tanzania"},
	{"ZNZ", "Zanzibar", "TZ", "Africa/Dar_es_Salaam", -6.222, 39.2249, 180, "zanzibar"},
	{"EBB", "Entebbe", "UG", "Africa/Kampala", 0.0424, 32.4435, 180, "entebbe,kampala,uganda"},
	{"MGQ", "Mogadishu", "SO", "Africa/Mogadishu", 2.0144, 45.3047, 180, "mogadishu,somalia"},
	{"JIB", "Djibouti", "DJ", "Africa/Djibouti", 11.5473, 43.1595, 180, "djibouti"},
	{"LOS", "Lagos", "NG", "Africa/Lagos", 6.5774, 3.3212, 60, "lagos,nigeria"},
	{"ABV", "Abuja", "NG", "Africa/Lagos", 9.0068, 7.2632, 60, "abuja"},
	{"KAN", "Kano", "NG", "Africa/Lagos", 12.0476, 8.5246, 60, "kano"},
	{"ACC", "Accra", "GH", "Africa/Accra", 5.6052, -0.1668, 0, "accra,ghana"},
	{"DSS", "Dakar", "SN", "Africa/Dakar", 14.67, -17.0733, 0, "dakar,senegal"},
	{"BKO", "Bamako", "ML", "Africa/Bamako", 12.5335, -7.9499, 0, "bamako,mali"},
	{"NIM", "Niamey", "NE", "Africa/Niamey", 13.4815, 2.1836, 60, "niamey,niger"},
	{"NDJ", "N'Djamena", "TD", "Africa/Ndjamena", 12.1337, 15.034, 60, "ndjamena,n'djamena,chad"},
	{"DLA", "Douala", "CM", "Africa/Douala", 4.0061, 9.7195, 60, "douala,cameroon"},
	{"CMN", "Casablanca", "MA", "Africa/Casablanca", 33.3675, -7.5898, 60, "casablanca,morocco,maroko"},
	{"RAK", "Marrakesh", "MA", "Africa/Casablanca", 31.6069, -8.0363, 60, "marrakesh,marrakech"},
	{"ALG", "Algiers", "DZ", "Africa/Algiers", 36.691, 3.2154, 60, "algiers,algeria,aljazair"},
	{"ORN", "Oran", "DZ", "Africa/Algiers", 35.6239, -0.6212, 60, "oran"},
	{"TUN", "Tunis", "TN", "Africa/Tunis", 36.851, 10.2272, 60, "tunis,tunisia"},
	{"MJI", "Tripoli", "LY", "Africa/Tripoli", 32.8941, 13.276, 120, "tripoli,libya"},
	{"JNB", "Johannesburg", "ZA", "Africa/Johannesburg", -26.1392, 28.246, 120, "johannesburg,south africa"},
	{"CPT", "Cape Town", "ZA", "Africa/Johannesburg", -33.9715, 18.6021, 120, "cape town"},
	{"DUR", "Durban", "ZA", "Africa/Johannesburg", -29.6144, 31.1197, 120, "durban"},
	{"MRU", "Mauritius", "MU", "Indian/Mauritius", -20.43, 57.6836, 240, "mauritius,port louis"},
	// Europe
	{"LHR", "London Heathrow", "GB", "Europe/London", 51.47, -0.4543, 0, "london,heathrow,uk,united kingdom,england,inggris"},
	{"LGW", "London Gatwick", "GB", "Europe/London", 51.1537, -0.1821, 0, "gatwick"},
	{"MAN", "Manchester", "GB", "Europe/London", 53.3537, -2.275, 0, "manchester"},
	{"BHX", "Birmingham", "GB", "Europe/London", 52.4539, -1.748, 0, "birmingham"},
	{"LBA", "Leeds Bradford", "GB", "Europe/London", 53.8659, -1.6606, 0, "leeds,bradford"},
	{"GLA", "Glasgow", "GB", "Europe/London", 55.8719, -4.4331, 0, "glasgow,scotland"},
	{"DUB", "Dublin", "IE", "Europe/Dublin", 53.4264, -6.2499, 0, "dublin,ireland"},
	{"CDG", "Paris", "FR", "Europe/Paris", 49.0097, 2.5479, 60, "paris,charles de gaulle,france,prancis"},
	{"MRS", "Marseille", "FR", "Europe/Paris", 43.4393, 5.2214, 60, "marseille"},
	{"LYS", "Lyon", "FR", "Europe/Paris", 45.7256, 5.0811, 60, "lyon"},
	{"FRA", "Frankfurt", "DE", "Europe/Berlin", 50.0379, 8.5622, 60, "frankfurt,germany,jerman"},
	{"MUC", "Munich", "DE", "Europe/Berlin", 48.3537, 11.775, 60, "munich,munchen"},
	{"BER", "Berlin", "DE", "Europe/Berlin", 52.3667, 13.5033, 60, "berlin"},
	{"DUS", "Düsseldorf", "DE", "Europe/Berlin", 51.2895, 6.7668, 60, "dusseldorf,duesseldorf,cologne,koln"},
	{"HAM", "Hamburg", "DE", "Europe/Berlin", 53.6304, 9.9882, 60, "hamburg"},
	{"AMS", "Amsterdam", "NL", "Europe/Amsterdam", 52.3105, 4.7683, 60, "amsterdam,netherlands,belanda,schiphol,rotterdam"},
	{"BRU", "Brussels", "BE", "Europe/Brussels", 50.901, 4.4844, 60, "brussels,belgium,antwerp"},
	{"MAD", "Madrid", "ES", "Europe/Madrid", 40.4983, -3.5676, 60, "madrid,spain,spanyol"},
	{"BCN", "Barcelona", "ES", "Europe/Madrid", 41.2974, 2.0833, 60, "barcelona"},
	{"LIS", "Lisbon", "PT", "Europe/Lisbon", 38.7742, -9.1342, 0, "lisbon,portugal"},
	{"FCO", "Rome", "IT", "Europe/Rome", 41.8003, 12.2389, 60, "rome,roma,italy,italia"},
	{"MXP", "Milan", "IT", "Europe/Rome", 45.6306, 8.7281, 60, "milan,milano"},
	{"ZRH", "Zurich", "CH", "Europe/Zurich", 47.4582, 8.5555, 60, "zurich,switzerland,swiss"},
	{"GVA", "Geneva", "CH", "Europe/Zurich", 46.2381, 6.109, 60, "geneva"},
	{"VIE", "Vienna", "AT", "Europe/Vienna", 48.1103, 16.5697, 60, "vienna,wien,austria"},
	{"CPH", "Copenhagen", "DK", "Europe/Copenhagen", 55.618, 12.656, 60, "copenhagen,denmark"},
	{"ARN", "Stockholm", "SE", "Europe/Stockholm", 59.6498, 17.9238, 60, "stockholm,sweden,swedia"},
	{"OSL", "Oslo", "NO", "Europe/Oslo", 60.1976, 11.1004, 60, "oslo,norway"},
	{"HEL", "Helsinki", "FI", "Europe/Helsinki", 60.3172, 24.9633, 120, "helsinki,finland"},
	{"WAW", "Warsaw", "PL", "Europe/Warsaw", 52.1657, 20.9671, 60, "warsaw,poland"},
	{"ATH", "Athens", "GR", "Europe/Athens", 37.9364, 23.9445, 120, "athens,greece"},
	{"SJJ", "Sarajevo", "BA", "Europe/Sarajevo", 43.8246, 18.3315, 60, "sarajevo,bosnia"},
	{"TIA", "Tirana", "AL", "Europe/Tirane", 41.4147, 19.7206, 60, "tirana,albania"},
	{"PRN", "Pristina", "XK", "Europe/Belgrade", 42.5728, 21.0358, 60, "pristina,prishtina,kosovo"},
	// Americas
	{"JFK", "New York", "US", "America/New_York", 40.6413, -73.7781, -300, "new york,nyc,jfk,usa,united states,amerika"},
	{"EWR", "Newark", "US", "America/New_York", 40.6895, -74.1745, -300, "newark,new jersey"},
	{"IAD", "Washington", "US", "America/New_York", 38.9531, -77.4565, -300, "washington,dulles,dc,virginia"},
	{"BOS", "Boston", "US", "America/New_York", 42.3656, -71.0096, -300, "boston"},
	{"PHL", "Philadelphia", "US", "America/New_York", 39.8744, -75.2424, -300, "philadelphia"},
	{"ATL", "Atlanta", "US", "America/New_York", 33.6407, -84.4277, -300, "atlanta"},
	{"MIA", "Miami", "US", "America/New_York", 25.7959, -80.287, -300, "miami,florida"},
	{"DTW", "Detroit", "US", "America/Detroit", 42.2162, -83.3554, -300, "detroit,dearborn,michigan"},
	{"ORD", "Chicago", "US", "America/Chicago", 41.9742, -87.9073, -360, "chicago"},
	{"IAH", "Houston", "US", "America/Chicago", 29.9902, -95.3368, -360, "houston,texas"},
	{"DFW", "Dallas", "US", "America/Chicago", 32.8998, -97.0403, -360, "dallas,fort worth"},
	{"MSP", "Minneapolis", "US", "America/Chicago", 44.8848, -93.2223, -360, "minneapolis,minnesota"},
	{"DEN", "Denver", "US", "America/Denver", 39.8561, -104.6737, -420, "denver"},
	{"LAX", "Los Angeles", "US", "America/Los_Angeles", 33.9416, -118.4085, -480, "los angeles,la,california"},
	{"SFO", "San Francisco", "US", "America/Los_Angeles", 37.6213, -122.379, -480, "san francisco,bay area"},
	{"SEA", "Seattle", "US", "America/Los_Angeles", 47.4502, -122.3088, -480, "seattle"},
	{"YYZ", "Toronto", "CA", "America/Toronto", 43.6777, -79.6248, -300, "toronto,canada,kanada,mississauga"},
	{"YUL", "Montreal", "CA", "America/Toronto", 45.4706, -73.7408, -300, "montreal"},
	{"YOW", "Ottawa", "CA", "America/Toronto", 45.3225, -75.6692, -300, "ottawa"},
	{"YVR", "Vancouver", "CA", "America/Vancouver", 49.1967, -123.1815, -480, "vancouver"},
	{"YYC", "Calgary", "CA", "America/Edmonton", 51.1215, -114.0076, -420, "calgary"},
	{"YEG", "Edmonton", "CA", "America/Edmonton", 53.3097, -113.58, -420, "edmonton"},
	{"MEX", "Mexico City", "MX", "America/Mexico_City", 19.4361, -99.0719, -360, "mexico city,mexico"},
	{"GRU", "São Paulo", "BR", "America/Sao_Paulo", -23.4356, -46.4731, -180, "sao paulo,brazil,brasil"},
	{"EZE", "Buenos Aires", "AR", "America/Argentina/Buenos_Aires", -34.8222, -58.5358, -180, "buenos aires,argentina"},
	{"POS", "Port of Spain", "TT", "America/Port_of_Spain", 10.5954, -61.3372, -240, "port of spain,trinidad"},
	{"GEO", "Georgetown", "GY", "America/Guyana", 6.4985, -58.2541, -240, "georgetown,guyana"},
}

var countryCurrency = map[string]string{
	"ID": "IDR", "MY": "MYR", "SG": "SGD", "BN": "USD", "TH": "THB", "PH": "USD", "VN": "USD", "MM": "USD",
	"HK": "HKD", "CN": "CNY", "KR": "KRW", "JP": "JPY", "AU": "AUD", "NZ": "USD",
	"PK": "USD", "IN": "USD", "BD": "USD", "LK": "USD", "MV": "USD", "NP": "USD", "AF": "USD",
	"AE": "AED", "QA": "QAR", "BH": "USD", "KW": "USD", "OM": "USD", "JO": "USD", "LB": "USD", "SY": "USD", "IQ": "USD", "IR": "USD", "YE": "USD",
	"TR": "EUR", "GB": "GBP", "IE": "EUR", "FR": "EUR", "DE": "EUR", "NL": "EUR", "BE": "EUR", "ES": "EUR", "PT": "EUR", "IT": "EUR",
	"AT": "EUR", "FI": "EUR", "GR": "EUR", "XK": "EUR", "CH": "EUR", "DK": "EUR", "SE": "EUR", "NO": "EUR", "PL": "EUR", "BA": "EUR", "AL": "EUR",
	"US": "USD", "CA": "USD", "MX": "USD", "BR": "USD", "AR": "USD", "TT": "USD", "GY": "USD",
}

func worldOrigins() []City {
	out := make([]City, 0, len(airports))
	for _, a := range airports {
		aliases := []string{strings.ToLower(a.iata)}
		for _, s := range strings.Split(a.aliases, ",") {
			if s = strings.TrimSpace(s); s != "" {
				aliases = append(aliases, s)
			}
		}
		cur := countryCurrency[a.country]
		if cur == "" {
			cur = "USD"
		}
		out = append(out, City{
			Code: a.iata, Label: a.city + " (" + a.iata + ")", Country: a.country, Airports: []string{a.iata},
			TimeZone: a.tz, Currency: cur, Aliases: aliases, Lat: a.lat, Lon: a.lon, UTCOffsetMin: a.utcMin,
		})
	}
	return out
}

// Saudi airports used by the destinations (for the sandbox flight model).
var SaudiAirports = map[string]City{
	"JED": {Code: "JED", Label: "Jeddah (JED)", Country: "SA", Airports: []string{"JED"}, TimeZone: "Asia/Riyadh", Lat: 21.6796, Lon: 39.1565, UTCOffsetMin: 180},
	"MED": {Code: "MED", Label: "Madinah (MED)", Country: "SA", Airports: []string{"MED"}, TimeZone: "Asia/Riyadh", Lat: 24.5534, Lon: 39.705, UTCOffsetMin: 180},
}

// Airport returns a known airport (origin or Saudi) by IATA code.
func Airport(code string) (City, bool) {
	if c, ok := SaudiAirports[code]; ok {
		return c, true
	}
	for _, c := range markets[MarketSaudi].origins {
		if c.Code == code {
			return c, true
		}
	}
	return City{}, false
}

// ArrivesNextDay estimates whether a flight from origin to the destination
// usually lands the day after departure, so the trip request can leave the
// requested nights between arrival and return. Long-haul flights (over
// about six hours) are usually overnight; regional ones land the same day.
// The Japan market's routes from Indonesia are overnight.
func ArrivesNextDay(origin, dest string) bool {
	o, ok := Airport(origin)
	if !ok || o.Lat == 0 && o.Lon == 0 {
		return true
	}
	d := SaudiAirports["JED"]
	if dest == "MED" {
		d = SaudiAirports["MED"]
	}
	const r = 6371.0
	rad := math.Pi / 180
	dlat, dlon := (d.Lat-o.Lat)*rad, (d.Lon-o.Lon)*rad
	a := math.Sin(dlat/2)*math.Sin(dlat/2) + math.Cos(o.Lat*rad)*math.Cos(d.Lat*rad)*math.Sin(dlon/2)*math.Sin(dlon/2)
	km := 2 * r * math.Asin(math.Sqrt(a))
	return km/820 > 6
}
