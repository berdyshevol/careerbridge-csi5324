package baylor.csi5324.careerbridge.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

// The PDF a Recruiter attaches to an Offer (UC-15 step 3). Its own table, so the file stays out of every read of an Offer.
@Entity
@Table(name = "offer_letters")
public class OfferLetter {

    public static final int MAX_FILE_SIZE = Resume.MAX_FILE_SIZE;

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    private Long offerLetterId;

    // The letter has no meaning without its offer: the database deletes it with the offer
    @OneToOne(optional = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    @JoinColumn(name = "offer_id", nullable = false, unique = true)
    private Offer offer;

    @Column(nullable = false)
    private String fileName;

    @Column(nullable = false)
    private long fileSize;

    // Mapped as Resume.content is, for the same reasons
    @Column(nullable = false, length = MAX_FILE_SIZE)
    @JdbcTypeCode(SqlTypes.VARBINARY)
    private byte[] content;

    public OfferLetter() {
    }

    public OfferLetter(Offer offer, String fileName, byte[] content) {
        this.offer = offer;
        this.fileName = fileName;
        this.fileSize = content.length;
        this.content = content;
    }

    public Long getOfferLetterId() {
        return offerLetterId;
    }

    public Offer getOffer() {
        return offer;
    }

    public String getFileName() {
        return fileName;
    }

    public long getFileSize() {
        return fileSize;
    }

    public byte[] getContent() {
        return content;
    }
}
