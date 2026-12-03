// Stand-in photos (Wikimedia Commons, freely licensed, stored in /public/media
// at 960 px), always labelled as illustrations and credited.
//
// Hotels without a photo of their own: generic hotel
// rooms, lobbies and a bathroom from Wikimedia Commons (freely licensed),
// stored in /public/media/hotels at 960 px. The card always labels them as
// an illustration and credits the photographer. Not photos of Saudi hotels.
export type PoolPhoto = { src: string; kind: "room" | "lobby" | "bathroom"; author: string; license: string; page: string };

export const HOTEL_POOL: PoolPhoto[] = [
  {"src":"/media/hotels/room-01.jpg","kind":"room","author":"Famartin","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:2021-10-11_17_21_07_View_across_a_standard_king_bedroom_towards_the_exit_on_the_22nd_floor_of_the_Diamond_Head_Tower_at_the_Hyatt_Regency_Waikiki_Resort_and_Spa_in_Waikiki,_Honolulu,_Oahu,_Hawaii.jpg"},
  {"src":"/media/hotels/room-02.jpg","kind":"room","author":"Famartin","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:2021-10-11_17_21_27_View_across_a_standard_king_bedroom_towards_the_exit_on_the_22nd_floor_of_the_Diamond_Head_Tower_at_the_Hyatt_Regency_Waikiki_Resort_and_Spa_in_Waikiki,_Honolulu,_Oahu,_Hawaii.jpg"},
  {"src":"/media/hotels/room-03.jpg","kind":"room","author":"Mike Peel","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:At_Wiki_Indaba_2024_143.jpg"},
  {"src":"/media/hotels/room-04.jpg","kind":"room","author":"Matti Blume","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Aloft,_Al_Rawdah_(IMG_20230812_182243).jpg"},
  {"src":"/media/hotels/room-05.jpg","kind":"room","author":"Mike Peel","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:At_Salvador,_Bahia_2025_206.jpg"},
  {"src":"/media/hotels/room-06.jpg","kind":"room","author":"BaonguyenCaravelas","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Caravelle_Saigon_-_Signature_Studio_Room.jpg"},
  {"src":"/media/hotels/room-07.jpg","kind":"room","author":"IHG","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:CrownePlaza_Interior_Melbourne.jpg"},
  {"src":"/media/hotels/room-08.jpg","kind":"room","author":"Allvin Garamar","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:EXECUTIVE_ROOM_-_Teraskita_Hotel_Makassar.jpg"},
  {"src":"/media/hotels/room-09.jpg","kind":"room","author":"PaulPMoroney","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Deluxe_Suite_bedroom.jpg"},
  {"src":"/media/hotels/room-10.jpg","kind":"room","author":"PaulPMoroney","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Executive_Suite_bedroom.jpg"},
  {"src":"/media/hotels/lobby-11.jpg","kind":"lobby","author":"Rockwell Land","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:The_Grove_Lobby.jpg"},
  {"src":"/media/hotels/lobby-12.jpg","kind":"lobby","author":"Basile Morin","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Lobby_of_the_hotel_Crowne_Plaza_Vientiane.jpg"},
  {"src":"/media/hotels/lobby-13.jpg","kind":"lobby","author":"JiriMatejicek","license":"CC BY-SA 3.0","page":"https://commons.wikimedia.org/wiki/File:Praha_Dejvice_Evropska_15_Hotel_Diplomat_vstupni_hala.jpg"},
  {"src":"/media/hotels/lobby-14.jpg","kind":"lobby","author":"Matti Blume","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Modern_Hotel,_Baku_(IMG_20190714_025335).jpg"},
  {"src":"/media/hotels/lobby-15.jpg","kind":"lobby","author":"Sergiy Galyonkin","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Sunlight_and_reflections_in_a_Gangneung_hotel_lobby_(55607724066).jpg"},
  {"src":"/media/hotels/bathroom-16.jpg","kind":"bathroom","author":"Famartin","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:2021-10-11_17_20_04_Bathroom_sink_within_a_standard_king_bedroom_on_the_22nd_floor_of_the_Diamond_Head_Tower_at_the_Hyatt_Regency_Waikiki_Resort_and_Spa_in_Waikiki,_Honolulu,_Oahu,_Hawaii.jpg"},
];

/** Dishes for places to eat without a photo of their own, by kind of food. */
export type FoodGroup = "arab" | "chicken" | "asian" | "coffee";
export type FoodPhoto = { src: string; group: FoodGroup; dish: { en: string; id: string }; author: string; license: string; page: string };

export const FOOD_POOL: FoodPhoto[] = [
  {"src":"/media/food/arab-01.jpg","group":"arab","dish":{"en":"Kabsa","id":"Kabsah"},"author":"Vengolis","license":"CC BY-SA 3.0","page":"https://commons.wikimedia.org/wiki/File:Kabsa_001.jpg"},
  {"src":"/media/food/arab-02.jpg","group":"arab","dish":{"en":"Kabsa","id":"Kabsah"},"author":"منال شحادة","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:%D9%83%D8%A8%D8%B3%D8%A9_%D8%A8%D8%A7%D9%84%D9%85%D9%83%D8%B3%D8%B1%D8%A7%D8%AA.jpg"},
  {"src":"/media/food/arab-03.jpg","group":"arab","dish":{"en":"Mandi","id":"Nasi mandi"},"author":"Malkawi99","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Mandi_with_Chickens.jpg"},
  {"src":"/media/food/arab-04.jpg","group":"arab","dish":{"en":"Mandi","id":"Nasi mandi"},"author":"Moheen Reeyad","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Mandi_Lamb_Shank,_Lepak_@_Sultan,_62_Bussorah_St,_Singapore_(02).jpg"},
  {"src":"/media/food/arab-05.jpg","group":"arab","dish":{"en":"Shawarma","id":"Syawarma"},"author":"Joe Foodie","license":"CC BY 2.0","page":"https://commons.wikimedia.org/wiki/File:Iraqi_cuisine-Mixed_Shawarma_platter.jpg"},
  {"src":"/media/food/arab-06.jpg","group":"arab","dish":{"en":"Shawarma","id":"Syawarma"},"author":"secretlondon123 from London","license":"CC BY-SA 2.0","page":"https://commons.wikimedia.org/wiki/File:Mixed_Shawarma_(2843435528).jpg"},
  {"src":"/media/food/arab-07.jpg","group":"arab","dish":{"en":"Falafel","id":"Falafel"},"author":"Ewan Munro from London","license":"CC BY-SA 2.0","page":"https://commons.wikimedia.org/wiki/File:Alwyne,_Canonbury,_London_(3694850159).jpg"},
  {"src":"/media/food/arab-08.jpg","group":"arab","dish":{"en":"Falafel","id":"Falafel"},"author":"やましこ","license":"CC BY-SA 2.0","page":"https://commons.wikimedia.org/wiki/File:Falafel_(49728839526).jpg"},
  {"src":"/media/food/arab-09.jpg","group":"arab","dish":{"en":"Hummus","id":"Hummus"},"author":"Ewan Munro from London","license":"CC BY-SA 2.0","page":"https://commons.wikimedia.org/wiki/File:Clifton,_St_Johns_Wood,_London_(3955162263).jpg"},
  {"src":"/media/food/arab-10.jpg","group":"arab","dish":{"en":"Hummus","id":"Hummus"},"author":"Another Believer","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Bluto%27s,_Portland,_Oregon_(2026)_-_2.jpg"},
  {"src":"/media/food/chicken-01.jpg","group":"chicken","dish":{"en":"Fried chicken","id":"Ayam goreng"},"author":"Irhanz","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Ayam_goreng_kalasan,_sleman.jpg"},
  {"src":"/media/food/chicken-02.jpg","group":"chicken","dish":{"en":"Fried chicken","id":"Ayam goreng"},"author":"Derk29","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Extreme_Plater.jpg"},
  {"src":"/media/food/chicken-03.jpg","group":"chicken","dish":{"en":"Burger","id":"Burger"},"author":"Horacio Cambeiro","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Hamburguesa_casera_preparada_en_Argentina_a_base_de_carne_vacuna_molida.jpg"},
  {"src":"/media/food/chicken-04.jpg","group":"chicken","dish":{"en":"Burger","id":"Burger"},"author":"Gnangcomapp","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Grilld_hamburger_gn.jpg"},
  {"src":"/media/food/chicken-05.jpg","group":"chicken","dish":{"en":"Burger","id":"Burger"},"author":"Horacio Cambeiro","license":"CC BY-SA 3.0","page":"https://commons.wikimedia.org/wiki/File:Homemade_Argentine_hamburger_with_fried_potatoes.jpg"},
  {"src":"/media/food/asian-01.jpg","group":"asian","dish":{"en":"Biryani","id":"Nasi biryani"},"author":"Miansari66","license":"CC0","page":"https://commons.wikimedia.org/wiki/File:Arabian_Camel_Meat_Biryani.JPG"},
  {"src":"/media/food/asian-02.jpg","group":"asian","dish":{"en":"Biryani","id":"Nasi biryani"},"author":"Hasna e","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Biriyani_rice.JPG"},
  {"src":"/media/food/asian-03.jpg","group":"asian","dish":{"en":"Biryani","id":"Nasi biryani"},"author":"Prashobpsb","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Biriyani_with_Cashews_and_Raisins.JPG"},
  {"src":"/media/food/asian-04.jpg","group":"asian","dish":{"en":"Biryani","id":"Nasi biryani"},"author":"MANIMI","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Biriyani1.jpg"},
  {"src":"/media/food/coffee-01.jpg","group":"coffee","dish":{"en":"Arabic coffee","id":"Kopi Arab"},"author":"أدوّن وأوثق أيامي بالصور","license":"CC BY 2.0","page":"https://commons.wikimedia.org/wiki/File:Arabic_coffee_1.jpg"},
  {"src":"/media/food/coffee-02.jpg","group":"coffee","dish":{"en":"Arabic coffee","id":"Kopi Arab"},"author":"أدوّن وأوثق أيامي بالصور","license":"CC BY 2.0","page":"https://commons.wikimedia.org/wiki/File:Finjan_Arabic_coffee.jpg"},
  {"src":"/media/food/coffee-03.jpg","group":"coffee","dish":{"en":"Arabic coffee","id":"Kopi Arab"},"author":"1507844 from Pixabay","license":"CC0","page":"https://commons.wikimedia.org/wiki/File:Dessert-Cafe-Coffee-Food-Arabic-Morning-Delicious-988329.jpg"},
  {"src":"/media/food/coffee-04.jpg","group":"coffee","dish":{"en":"Arabic coffee","id":"Kopi Arab"},"author":"Mike Peel","license":"CC BY-SA 4.0","page":"https://commons.wikimedia.org/wiki/File:Al_Kabir_Culinaria_Libanesa_2019_02.jpg"},
];
