GROUPS = {
    "Team and ball sports": "Cricket|Football|Futsal|Basketball|Volleyball|Beach Volleyball|Kabaddi|Kho Kho|Field Hockey|Ice Hockey|Handball|Rugby|American Football|Baseball|Softball|Netball|Lacrosse|Floorball|Ultimate Frisbee|Dodgeball|Flag Football",
    "Racket sports": "Badminton|Tennis|Table Tennis|Squash|Padel|Pickleball",
    "Endurance and outdoor": "Running|Athletics|Cycling|Mountain Biking|Triathlon|Trail Running|Rowing|Swimming|Golf",
    "Fitness and combat": "Gym and Fitness|Functional Fitness|Weightlifting|Boxing|Wrestling|Mixed Martial Arts|Karate|Taekwondo|Judo|Yoga",
    "Other teamwear": "Esports|Corporate and Event Teamwear",
}
FEATURED = [
    "Cricket",
    "Football",
    "Kabaddi",
    "Basketball",
    "Volleyball",
    "Badminton",
    "Tennis",
    "Field Hockey",
]
FAMILIES = {
    "Cricket": (
        "Polo jersey",
        "Round-neck jersey",
        None,  # Retired cricket-3. Keep subsequent product IDs stable.
        "Full cricket kit",
    ),
    "Football": ("V-neck jersey", "Round-neck jersey", "Match shorts", "Full team kit"),
    "Basketball": (
        "Sleeveless jersey",
        "Match shorts",
        "Training T-shirt",
        "Reversible singlet",
    ),
    "Volleyball": ("V-neck jersey", "Match shorts", "Sleeveless jersey", "Warm-up top"),
    "Kabaddi": (
        "Round-neck jersey",
        "Match shorts",
        "Compression shirt",
        "Sleeveless jersey",
    ),
    "Badminton": (
        "Polo jersey",
        "Training T-shirt",
        "Court shorts",
        "Sleeveless jersey",
    ),
    "Tennis": ("Polo jersey", "Court shorts", "Sleeveless jersey", "Warm-up top", "Court skirt"),
    "Field Hockey": (
        "V-neck jersey",
        "Match shorts",
        "Long-sleeve jersey",
        "Training bib",
    ),
    "Ice Hockey": ("Long-sleeve jersey",),
    "Beach Volleyball": ("Sleeveless jersey",),
    "Kho Kho": ("Match shorts",),
    "Rugby": ("Rugby polo",),
    "American Football": ("V-neck jersey",),
    "Baseball": ("Button-front jersey",),
    "Softball": ("Button-front jersey",),
    "Netball": ("Training bib",),
    "Lacrosse": ("Match shorts",),
    "Running": ("Running singlet",),
    "Athletics": ("Running singlet",),
    "Trail Running": ("Running singlet",),
    "Cycling": ("Cycling jersey",),
    "Mountain Biking": ("Long-sleeve jersey",),
    "Triathlon": ("Training singlet",),
    "Rowing": ("Training singlet",),
    "Swimming": ("Deck training T-shirt",),
    "Golf": ("Polo jersey",),
    "Weightlifting": ("Training singlet",),
    "Boxing": ("Training shorts",),
    "Wrestling": ("Training singlet",),
    "Mixed Martial Arts": ("Compression shirt",),
    "Karate": ("Warm-up top",),
    "Taekwondo": ("Warm-up top",),
    "Judo": ("Warm-up top",),
    "Yoga": ("Training T-shirt",),
    "Esports": ("Gaming jersey", "Hoodie"),
    "Corporate and Event Teamwear": ("Team polo", "Tracksuit", "Warm-up jacket"),
}
PALETTES = [
    ["#171b19", "#c6ff00", "#a2ada8"],
    ["#163e7e", "#75d1f0", "#ffffff"],
    ["#a72835", "#ffe1cf", "#ffffff"],
    ["#663ca4", "#f0aaed", "#ffffff"],
]
SIZES = ["YXS", "YS", "YM", "YL", "XS", "S", "M", "L", "XL", "XXL", "3XL"]


def slug(name):
    return name.lower().replace(" ", "-")


def catalogue():
    sports, products = [], []
    for group, names in GROUPS.items():
        for name in names.split("|"):
            key = slug(name)
            image = f"/art/{key}.webp" if name in [*FEATURED, "Ice Hockey"] else None
            sports.append(
                dict(
                    id=key,
                    name=name,
                    group=group,
                    featured=name in FEATURED,
                    image=image,
                )
            )
            for i, kind in enumerate(FAMILIES.get(name, ("Training T-shirt",))):
                if kind is None:
                    continue
                t = kind.lower()
                family = (
                    "cricket-kit"
                    if t == "full cricket kit"
                    else (
                        "kit"
                        if t == "full team kit"
                        else (
                            "tracksuit"
                            if t == "tracksuit"
                            else (
                                "hoodie"
                                if t == "hoodie"
                                else (
                                    "shorts"
                                    if "shorts" in t
                                    else (
                                        "trousers"
                                        if "trousers" in t
                                        else (
                                            "sleeveless"
                                            if any(
                                                k in t
                                                for k in (
                                                    "sleeveless",
                                                    "singlet",
                                                    "bib",
                                                )
                                            )
                                            else (
                                                "polo"
                                                if "polo" in t
                                                else (
                                                    "long"
                                                    if any(
                                                        k in t
                                                        for k in (
                                                            "long-sleeve",
                                                            "warm-up",
                                                            "jacket",
                                                        )
                                                    )
                                                    else "jersey"
                                                )
                                            )
                                        )
                                    )
                                )
                            )
                        )
                    )
                )
                if t == "court skirt":
                    family = "skirt"
                elif t == "v-neck jersey":
                    family = "football" if name=="Football" else "vneck"
                elif t == "running singlet":
                    family = "singlet"
                elif t == "cycling jersey":
                    family = "cycling"
                if family in ("trousers", "kit", "cricket-kit", "tracksuit"):
                    continue
                products.append(
                    dict(
                        id=f"{key}-{i+1}",
                        sport=key,
                        sportName=name,
                        name=f"{['Velocity','Circuit','Apex','Striker','Motion'][i]} {kind}",
                        kind=kind,
                        family=family,
                        price=699
                        + (i * 175)
                        + (
                            600
                            if family in ("kit", "cricket-kit", "tracksuit")
                            else (
                                180
                                if family == "hoodie"
                                else (
                                    100 if family in ("polo", "long", "trousers") else 0
                                )
                            )
                        ),
                        colors=PALETTES[(len(sports) + i - 1) % 4],
                        sizes=SIZES,
                        fits=["Unisex", "Men", "Women", "Junior"],
                        available=True,
                        fabric="Performance polyester knit",
                        description=f"Custom {kind.lower()} for {name.lower()} teams. Choose your colours, then add player names, numbers and logos in the designer.",
                    )
                )
                if i == 0 and not image:
                    sports[-1][
                        "thumbnail"
                    ] = f"/art/products/{family}-{products[-1]['colors'][0][1:]}-front.webp"
    return sports, products
