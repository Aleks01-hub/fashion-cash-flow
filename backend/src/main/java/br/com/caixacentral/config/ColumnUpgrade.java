package br.com.caixacentral.config;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Databases created by earlier versions have 64 KB columns, too small for product photos and for a long
 * ficha history. Hibernate does not change existing columns, so they are widened here. Nothing is lost.
 */
@Component
public class ColumnUpgrade implements SmartInitializingSingleton {
    private static final Logger log = LoggerFactory.getLogger(ColumnUpgrade.class);
    private static final List<String[]> COLUMNS = List.of(
        new String[] {"customers", "payments_json"},
        new String[] {"customers", "purchases_json"},
        new String[] {"products", "photo"},
        new String[] {"products", "variations_json"},
        new String[] {"products", "details_json"});

    private final DataSource dataSource;

    public ColumnUpgrade(DataSource dataSource) { this.dataSource = dataSource; }

    /** Runs after Hibernate has prepared the tables and before the API accepts any request. */
    @Override
    public void afterSingletonsInstantiated() {
        try (Connection connection = dataSource.getConnection()) {
            if (!"MySQL".equalsIgnoreCase(connection.getMetaData().getDatabaseProductName())) return;
        } catch (SQLException ex) {
            throw new IllegalStateException("Could not check the database", ex);
        }
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        for (String[] column : COLUMNS) {
            List<String> type = jdbc.queryForList(
                "SELECT data_type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?",
                String.class, column[0], column[1]);
            if (type.size() == 1 && "text".equalsIgnoreCase(type.get(0))) {
                jdbc.execute("ALTER TABLE " + column[0] + " MODIFY " + column[1] + " MEDIUMTEXT");
                log.info("Widened column {}.{}", column[0], column[1]);
            }
        }
    }
}
